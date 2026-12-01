import { IDBKeyRange, indexedDB } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FrotaOfflineDatabase } from '@/lib/offline/database'
import { perfilPossuiMapaAvarias } from '@/lib/checklist-avarias'
import {
  addPhoto,
  cleanupConfirmedPayload,
  createChecklistDraft,
  freezeChecklist,
  recoverInterruptedSync,
  saveAnswer,
  storeSnapshot,
} from '@/lib/offline/repository'
import {
  classifySyncError,
  runPendingSync,
  type SyncDependencies,
} from '@/lib/offline/sync-engine'
import {
  OPERATION_STAGE,
  PHOTO_SYNC_STATUS,
  SYNC_ERROR_KIND,
  SYNC_STATUS,
  type OfflineChecklist,
  type OfflineChecklistSubmission,
  type OfflineSnapshot,
} from '@/lib/offline/types'

const databases: FrotaOfflineDatabase[] = []

function createDatabase(name = `offline-test-${crypto.randomUUID()}`) {
  const database = new FrotaOfflineDatabase(name, { indexedDB, IDBKeyRange })
  databases.push(database)
  return database
}

function snapshotFixture(): OfflineSnapshot {
  return {
    id: crypto.randomUUID(),
    userId: '10000000-0000-4000-8000-000000000001',
    vehicleId: '20000000-0000-4000-8000-000000000001',
    profileCode: 'cavalo_padrao',
    templateVersionId: '30000000-0000-4000-8000-000000000001',
    version: 'frota-checklist-v1:test',
    format: 'frota-checklist-v1',
    syncedAt: '2026-08-24T12:00:00.000Z',
    payload: {
      identity: {
        user_id: '10000000-0000-4000-8000-000000000001',
        nome: 'Motorista Teste',
        email: 'motorista@example.test',
        perfil: 'motorista',
      },
      permissions: [],
      vehicles: [
        {
          id: '20000000-0000-4000-8000-000000000001',
          placa: 'TRZ0001',
          codigo_frota: '001',
          tipo: 'cavalo',
          km_atual: 1000,
          checklist_base_concluido: true,
        },
      ],
      drivers: [],
      checklist: {
        veiculo: {
          id: '20000000-0000-4000-8000-000000000001',
          placa: 'TRZ0001',
          codigo_frota: '001',
          tipo: 'cavalo',
          km_atual: 1000,
          checklist_base_concluido: true,
        },
        perfil: {
          id: '40000000-0000-4000-8000-000000000001',
          codigo: 'cavalo_padrao',
          nome: 'Cavalo',
          layout_mobile: 'padrao',
          controlador_modulo_id: null,
          intervalo_dias: 15,
        },
        template_version_id: '30000000-0000-4000-8000-000000000001',
        template_nome: 'Checklist Cavalo',
        versao: 1,
        natureza: 'periodico',
        contexto: {
          contexto_id: '50000000-0000-4000-8000-000000000001',
          contexto_codigo: 'periodico',
          contexto_nome: 'Periódico',
          contexto_descricao: null,
          natureza: 'periodico',
          padrao: true,
        },
        contextos_disponiveis: [],
        pendencias_ativas: [],
        categorias: [
          {
            id: '60000000-0000-4000-8000-000000000001',
            nome: 'Segurança',
            descricao: null,
            checklist_items: [
              {
                id: '70000000-0000-4000-8000-000000000001',
                nome: 'Freios',
                descricao: null,
                exige_foto: false,
                exige_obs_se_nao_ok: true,
                item_critico: true,
                foto_politica: {
                  exige_na_natureza: false,
                  exige_se_nao_ok: true,
                },
              },
            ],
          },
        ],
      },
      base_photo_slots: [],
      custody: {
        offline_supported: false,
        reason: 'Concorrência exige validação online.',
        remote_state_captured_at: '2026-08-24T12:00:00.000Z',
      },
    },
  }
}

async function preparedDraft(database: FrotaOfflineDatabase) {
  const snapshot = snapshotFixture()
  await storeSnapshot(snapshot, database)
  const checklist = await createChecklistDraft(
    { snapshot, km: 1010 },
    database
  )
  const answer = (await database.answers.where('checklistId').equals(checklist.id).first())!
  await saveAnswer(
    {
      ...answer,
      answer: 'nao_ok',
      notes: 'Desgaste constatado',
      defectIds: ['80000000-0000-4000-8000-000000000001'],
    },
    database
  )
  return { snapshot, checklist, answer }
}

function submissionFixture(
  checklist: OfflineChecklist
): OfflineChecklistSubmission {
  return {
    checklist_id: checklist.id,
    veiculo_id: checklist.vehicleId,
    template_version_id: '30000000-0000-4000-8000-000000000001',
    checklist_perfil_id: '40000000-0000-4000-8000-000000000001',
    contexto_id: checklist.contextId,
    tipo: checklist.nature,
    km: checklist.km ?? undefined,
    respostas: [
      {
        item_id: '70000000-0000-4000-8000-000000000001',
        resposta: 'nao_ok',
        observacao: 'Desgaste constatado',
        defeito_ids: ['80000000-0000-4000-8000-000000000001'],
      },
    ],
    offline: {
      operation_id: checklist.operationId,
      payload_hash: 'fingerprint-test',
      snapshot_version: 'frota-checklist-v1:test',
      snapshot_at: '2026-08-24T12:00:00.000Z',
      km_baseline: 1000,
      started_at: checklist.createdAt,
      finalized_at: '2026-08-24T13:00:00.000Z',
    },
  }
}

async function queuedChecklist(database: FrotaOfflineDatabase, photoCount = 0) {
  const { checklist } = await preparedDraft(database)
  for (let index = 0; index < photoCount; index += 1) {
    await addPhoto(
      {
        checklist,
        ownerType: 'ANSWER',
        ownerId: '70000000-0000-4000-8000-000000000001',
        fileName: `photo-${index}.jpg`,
        mimeType: 'image/jpeg',
        blob: new Blob([`photo-${index}`], { type: 'image/jpeg' }),
      },
      database
    )
  }
  const submission = submissionFixture(checklist)
  await freezeChecklist(checklist.id, submission, 'fingerprint-test', database)
  return { checklist, submission }
}

function dependencies(
  database: FrotaOfflineDatabase,
  overrides: Partial<SyncDependencies> = {}
): SyncDependencies {
  return {
    database,
    isOnline: () => true,
    uploadPhoto: vi.fn(async () => undefined),
    submitChecklist: vi.fn(async (payload) => ({
      checklistId: payload.checklist_id,
    })),
    now: () => new Date('2026-08-24T14:00:00.000Z'),
    ...overrides,
  }
}

afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close()
    await database.delete()
  }
})

describe('persistência local', () => {
  it('persiste draft, resposta e etapa após reload', async () => {
    const database = createDatabase()
    const { checklist, answer } = await preparedDraft(database)

    const storedChecklist = await database.checklists.get(checklist.id)
    const storedAnswer = await database.answers.get(answer.id)

    expect(storedChecklist?.status).toBe(SYNC_STATUS.LOCAL_DRAFT)
    expect(storedAnswer?.answer).toBe('nao_ok')
    expect(storedAnswer?.notes).toBe('Desgaste constatado')
  })

  it('reabre o mesmo IndexedDB após restart sem perder Blob ou draft', async () => {
    const name = `offline-restart-${crypto.randomUUID()}`
    const first = createDatabase(name)
    const { checklist } = await preparedDraft(first)
    await addPhoto(
      {
        checklist,
        ownerType: 'ANSWER',
        ownerId: '70000000-0000-4000-8000-000000000001',
        fileName: 'restart.jpg',
        mimeType: 'image/jpeg',
        blob: new Blob(['persistent-photo'], { type: 'image/jpeg' }),
      },
      first
    )
    first.close()

    const reopened = createDatabase(name)
    const storedDraft = await reopened.checklists.get(checklist.id)
    const storedPhoto = await reopened.photos.where('checklistId').equals(checklist.id).first()

    expect(storedDraft?.status).toBe(SYNC_STATUS.LOCAL_DRAFT)
    expect(await storedPhoto?.blob.text()).toBe('persistent-photo')
  })

  it('congela atomicamente o payload e cria uma única operação', async () => {
    const database = createDatabase()
    const { checklist, submission } = await queuedChecklist(database)

    await freezeChecklist(checklist.id, submission, 'fingerprint-test', database)

    expect(await database.operations.count()).toBe(1)
    expect((await database.checklists.get(checklist.id))?.status).toBe(
      SYNC_STATUS.PENDING_SYNC
    )
    expect(
      (await database.checklists.get(checklist.id))?.frozenPayload?.respostas[0]
    ).toMatchObject({
      resposta: 'nao_ok',
      observacao: 'Desgaste constatado',
      defeito_ids: ['80000000-0000-4000-8000-000000000001'],
    })
    await expect(
      saveAnswer(
        {
          ...(await database.answers.where('checklistId').equals(checklist.id).first())!,
          answer: 'ok',
        },
        database
      )
    ).rejects.toThrow('congelado')
  })

  it.each([
    ['cavalo', 1010, false],
    ['carreta_p4', null, false],
    ['veiculo_leve_gol', 1010, true],
    ['veiculo_leve_fiorino', 1010, true],
  ] as const)(
    'usa o mesmo repositório para o perfil %s',
    async (profileCode, km, visualMap) => {
      const database = createDatabase()
      const snapshot = snapshotFixture()
      snapshot.profileCode = profileCode
      snapshot.payload.checklist.perfil.codigo = profileCode
      await storeSnapshot(snapshot, database)

      const checklist = await createChecklistDraft({ snapshot, km }, database)

      expect(checklist.km).toBe(km)
      expect(await database.answers.where('checklistId').equals(checklist.id).count()).toBe(1)
      expect(perfilPossuiMapaAvarias(profileCode)).toBe(visualMap)
    }
  )
})

describe('fila e sincronização', () => {
  it('mantém o mesmo payload e reenvia os blobs removidos após rollback confirmado', async () => {
    const database = createDatabase()
    await queuedChecklist(database, 1)
    const upload = vi.fn(async () => {})
    const submit = vi.fn(async (payload: OfflineChecklistSubmission) => ({ checklistId: payload.checklist_id }))
      .mockRejectedValueOnce(new Error('OFFLINE_RETRYABLE: CHECKLIST_ROLLED_BACK: gravação revertida'))
    const deps = dependencies(database, { uploadPhoto: upload, submitChecklist: submit })
    await runPendingSync(deps, { force: true })
    await runPendingSync(deps, { force: true })
    expect(upload).toHaveBeenCalledTimes(2)
    expect(submit).toHaveBeenCalledTimes(2)
    expect(submit.mock.calls[0][0]).toEqual(submit.mock.calls[1][0])
  })

  it('respeita a ordem fotos -> banco e limpa somente após confirmação', async () => {
    const database = createDatabase()
    const { checklist } = await queuedChecklist(database, 2)
    const events: string[] = []
    const deps = dependencies(database, {
      uploadPhoto: vi.fn(async (photo) => {
        events.push(`photo:${photo.originalName}`)
      }),
      submitChecklist: vi.fn(async (payload) => {
        events.push('database')
        expect(await database.photos.where('checklistId').equals(checklist.id).count()).toBe(2)
        return { checklistId: payload.checklist_id }
      }),
    })

    const result = await runPendingSync(deps)

    expect(result).toEqual({ processed: 1, synced: 1 })
    expect(events.slice(0, 2).sort()).toEqual([
      'photo:photo-0.jpg',
      'photo:photo-1.jpg',
    ])
    expect(events.at(-1)).toBe('database')
    expect((await database.operations.get(checklist.operationId))?.stage).toBe(
      OPERATION_STAGE.CONFIRMED
    )
    expect(await database.photos.where('checklistId').equals(checklist.id).count()).toBe(0)
    expect(await database.answers.where('checklistId').equals(checklist.id).count()).toBe(0)
  })

  it('retoma apenas a foto pendente após falha parcial', async () => {
    const database = createDatabase()
    const { checklist } = await queuedChecklist(database, 2)
    let firstAttempt = true
    let attemptedUploads = 0
    const uploaded: string[] = []
    const submit = vi.fn(async (payload: OfflineChecklistSubmission) => ({
      checklistId: payload.checklist_id,
    }))
    const deps = dependencies(database, {
      uploadPhoto: vi.fn(async (photo) => {
        attemptedUploads += 1
        if (firstAttempt && attemptedUploads === 2) {
          throw new Error('Network request failed')
        }
        uploaded.push(photo.originalName)
      }),
      submitChecklist: submit,
    })

    await runPendingSync(deps, { force: true })
    expect(uploaded).toHaveLength(1)
    expect(submit).not.toHaveBeenCalled()
    const partialStatuses = (
      await database.photos.where('checklistId').equals(checklist.id).toArray()
    ).map((photo) => photo.status)
    expect(partialStatuses.filter((status) => status === PHOTO_SYNC_STATUS.UPLOADED)).toHaveLength(1)
    expect(partialStatuses.filter((status) => status === PHOTO_SYNC_STATUS.PENDING)).toHaveLength(1)

    firstAttempt = false
    await runPendingSync(deps, { force: true })
    expect(uploaded.sort()).toEqual(['photo-0.jpg', 'photo-1.jpg'])
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('não reenvia uma operação já confirmada', async () => {
    const database = createDatabase()
    await queuedChecklist(database)
    const submit = vi.fn(async (payload: OfflineChecklistSubmission) => ({
      checklistId: payload.checklist_id,
    }))
    const deps = dependencies(database, { submitChecklist: submit })

    await runPendingSync(deps)
    await runPendingSync(deps, { force: true })

    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('recupera SYNCING/UPLOADING após restart', async () => {
    const database = createDatabase()
    const { checklist } = await queuedChecklist(database, 1)
    const photo = await database.photos.where('checklistId').equals(checklist.id).first()
    await database.operations.update(checklist.operationId, {
      status: SYNC_STATUS.SYNCING,
    })
    await database.checklists.update(checklist.id, { status: SYNC_STATUS.SYNCING })
    await database.photos.update(photo!.id, {
      status: PHOTO_SYNC_STATUS.UPLOADING,
    })

    await recoverInterruptedSync(database)

    expect((await database.operations.get(checklist.operationId))?.status).toBe(
      SYNC_STATUS.PENDING_SYNC
    )
    expect((await database.photos.get(photo!.id))?.status).toBe(
      PHOTO_SYNC_STATUS.PENDING
    )
  })
})

describe('erros, conflitos e retenção', () => {
  it('classifica auth required e preserva payload/foto', async () => {
    const database = createDatabase()
    const { checklist } = await queuedChecklist(database, 1)
    await runPendingSync(
      dependencies(database, {
        submitChecklist: vi.fn(async () => {
          throw new Error('Usuário não autenticado.')
        }),
      }),
      { force: true }
    )

    const operation = await database.operations.get(checklist.operationId)
    expect(operation?.errorKind).toBe(SYNC_ERROR_KIND.AUTH_REQUIRED)
    expect((await database.checklists.get(checklist.id))?.frozenPayload).not.toBeNull()
    expect(await database.photos.where('checklistId').equals(checklist.id).count()).toBe(1)
  })

  it('marca conflito sem apagar o trabalho local', async () => {
    const database = createDatabase()
    const { checklist } = await queuedChecklist(database)
    await runPendingSync(
      dependencies(database, {
        submitChecklist: vi.fn(async () => {
          throw new Error('OFFLINE_CONFLICT_KM: KM remoto mudou.')
        }),
      }),
      { force: true }
    )

    expect((await database.operations.get(checklist.operationId))?.status).toBe(
      SYNC_STATUS.CONFLICT
    )
    expect((await database.checklists.get(checklist.id))?.frozenPayload).not.toBeNull()
  })

  it('impede limpeza antes da confirmação', async () => {
    const database = createDatabase()
    const { checklist } = await queuedChecklist(database, 1)

    await expect(cleanupConfirmedPayload(checklist.id, database)).rejects.toThrow(
      'confirmação completa'
    )
    expect(await database.photos.where('checklistId').equals(checklist.id).count()).toBe(1)
  })

  it('classifica rede, autenticação, conflito e erro permanente', () => {
    expect(classifySyncError(new Error('Failed to fetch')).kind).toBe(
      SYNC_ERROR_KIND.RETRYABLE
    )
    expect(classifySyncError(new Error('JWT expired')).kind).toBe(
      SYNC_ERROR_KIND.AUTH_REQUIRED
    )
    expect(classifySyncError(new Error('OFFLINE_CONFLICT: changed')).kind).toBe(
      SYNC_ERROR_KIND.CONFLICT
    )
    expect(
      classifySyncError(new Error('OFFLINE_PERMANENT_ERROR: invalid')).kind
    ).toBe(SYNC_ERROR_KIND.PERMANENT_ERROR)
  })
})
