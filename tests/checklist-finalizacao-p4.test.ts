import { beforeEach, describe, expect, it, vi } from 'vitest'
import { finalizarChecklistOnline, type FinalizarChecklistInput } from '@/lib/actions/checklists'
import { sha256Hex } from '@/lib/offline/fingerprint'
import { rollbackDefinitivoChecklist } from '@/lib/checklist-finalization-result'

const { configuracao, persistir, consultar, limpar, notificar } = vi.hoisted(() => ({
  configuracao: { perfil: 'carreta_p4' },
  persistir: vi.fn(),
  consultar: vi.fn(),
  limpar: vi.fn(),
  notificar: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/email/os', () => ({ notificarOrdensCriadasDoChecklist: notificar }))
vi.mock('@/lib/actions/checklist-profile-access', () => ({
  assertPerfilChecklistAutorizado: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'operador' } } }) },
    from: (tabela: string) => {
      const registros: Record<string, unknown> = {
        veiculos: { checklist_perfil_id: 'perfil', km_atual: null },
        checklist_perfis: { codigo: configuracao.perfil, template_id: 'template' },
        checklist_template_versions: { publicado: true, template_id: 'template' },
        checklist_items: [{ id: 'item', nome: 'Estrutura', tipo_detalhamento: 'padrao' }],
        checklist_item_foto_politicas: [],
      }
      if (!(tabela in registros)) throw new Error('Consulta inesperada: ' + tabela)
      const resultado = { data: registros[tabela], error: null }
      const consulta = {
        select: () => consulta, eq: () => consulta,
        single: async () => resultado, in: async () => resultado,
      }
      return consulta
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: consultar }) }) }),
    rpc: async (nome: string, args: unknown) => {
      if (nome === 'persistir_finalizacao_checklist') return persistir(args)
      if (nome === 'fotos_checklist_revertido') return limpar(args)
      throw new Error('RPC inesperada: ' + nome)
    },
  }),
}))

const foto = {
  storage_path: 'veiculo/tentativa/foto.jpg',
  nome_original: 'foto.jpg',
  tamanho_bytes: 100,
  mime_type: 'image/jpeg',
}
const envio: FinalizarChecklistInput = {
  checklist_id: '08c94772-968a-4ff4-8f69-aea9151cdf35',
  veiculo_id: 'veiculo',
  template_version_id: 'versao',
  contexto_id: 'contexto',
  tipo: 'operacional',
  respostas: [{ item_id: 'item', resposta: 'ok', fotos: [foto] }],
}

beforeEach(() => {
  consultar.mockReset().mockResolvedValue({ data: null, error: null })
  limpar.mockReset().mockResolvedValue({ data: [], error: null })
  notificar.mockReset().mockResolvedValue([])
})

describe('quilometragem na finalização do checklist', () => {
  beforeEach(() => {
    configuracao.perfil = 'carreta_p4'
    persistir.mockReset().mockImplementation(({ p_dados }) => {
      // Replica a condição aplicada pelo marco registrado no banco.
      if (configuracao.perfil === 'carreta_p4' && p_dados.checklist.km !== null) {
        return { data: null, error: { code: 'P0001', message: 'P4 nao possui hodometro proprio.' } }
      }
      return { data: { checklistId: envio.checklist_id, idempotentReplay: true }, error: null }
    })
  })

  it('aceita o 0 do formulário P4 e persiste sem KM, mantendo evidência e tentativa', async () => {
    const input = { ...envio, km: 0, km_origem: 'nao_aplica' as const }
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: true })
    expect(persistir).toHaveBeenCalledWith(expect.objectContaining({
      p_dados: expect.objectContaining({
        checklist: expect.objectContaining({ id: envio.checklist_id, km: null }),
        caminhos_fotos: [foto.storage_path],
      }),
    }))
    expect(input.km).toBe(0)
  })

  it('mantém o valor numérico para veículo com hodômetro', async () => {
    configuracao.perfil = 'cavalo'
    const input = { ...envio, km: 240000, km_origem: 'manual' as const, km_justificativa: 'Leitura do painel' }
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: true })
    expect(persistir).toHaveBeenCalledWith(expect.objectContaining({
      p_dados: expect.objectContaining({ checklist: expect.objectContaining({ km: 240000 }) }),
    }))
  })
})

describe('reconciliação da finalização online sem nova RPC', () => {
  const input = { ...envio, km: 0, km_origem: 'nao_aplica' as const }
  const resultado = {
    checklistId: envio.checklist_id, dataProximaAuditoria: null,
    ordensGeradas: [{ id: 'os-confirmada' }], validacoesPendencias: [], idempotentReplay: false,
  }
  async function registro(ator = 'operador', hash?: string) {
    return { data: {
      id: input.checklist_id, responsavel_id: ator,
      finalizacao_hash: hash ?? await sha256Hex(input), finalizacao_resultado: resultado,
    }, error: null }
  }
  beforeEach(() => {
    configuracao.perfil = 'carreta_p4'
    persistir.mockReset().mockResolvedValue({ data: resultado, error: null })
  })
  it('recupera o resultado anterior sem persistir novamente', async () => {
    consultar.mockResolvedValueOnce(await registro())
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: true, data: { ...resultado, idempotentReplay: true } })
    expect(persistir).not.toHaveBeenCalled()
    expect(limpar).not.toHaveBeenCalled()
    expect(notificar).not.toHaveBeenCalled()
  })
  it('recupera o commit após erro de transporte retornado pela RPC', async () => {
    consultar.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce(await registro())
    persistir.mockResolvedValueOnce({ data: null, error: { code: '08006', message: 'connection lost' } })
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: true, data: { ...resultado, idempotentReplay: true } })
    expect(persistir).toHaveBeenCalledTimes(1)
    expect(limpar).not.toHaveBeenCalled()
    expect(notificar).not.toHaveBeenCalled()
  })
  it('recupera o commit após rejeição da promessa da RPC', async () => {
    consultar.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce(await registro())
    persistir.mockRejectedValueOnce(new Error('fetch failed'))
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: true, data: { idempotentReplay: true } })
    expect(persistir).toHaveBeenCalledTimes(1)
    expect(limpar).not.toHaveBeenCalled()
  })
  it('recupera o commit quando a resposta não contém dados', async () => {
    consultar.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce(await registro())
    persistir.mockResolvedValueOnce({ data: null, error: null })
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: true, data: { idempotentReplay: true } })
    expect(limpar).not.toHaveBeenCalled()
  })
  it.each(['08006', '40003', '57014', '57P01', 'PGRST000', ''])('preserva tentativa sem confirmação (%s)', async (code) => {
    persistir.mockResolvedValueOnce({ data: null, error: { code, message: 'indisponível' } })
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: false, rolledBack: false })
    expect(consultar).toHaveBeenCalledTimes(2)
    expect(limpar).not.toHaveBeenCalled()
  })
  it('não limpa fotos quando a própria consulta de confirmação falha', async () => {
    consultar.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: null, error: { message: 'indisponível' } })
    persistir.mockResolvedValueOnce({ data: null, error: { code: '23514', message: 'restrição' } })
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: false, rolledBack: false })
    expect(limpar).not.toHaveBeenCalled()
  })
  it('não devolve resultado de outro usuário nem limpa suas evidências', async () => {
    consultar.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce(await registro('outro'))
    persistir.mockRejectedValueOnce(new Error('conexão perdida'))
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: false, rolledBack: false })
    expect(limpar).not.toHaveBeenCalled()
  })
  it('não aceita payload diferente para o mesmo ID', async () => {
    consultar.mockResolvedValueOnce(await registro('operador', 'hash-divergente'))
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: false, rolledBack: false })
    expect(persistir).not.toHaveBeenCalled()
    expect(limpar).not.toHaveBeenCalled()
  })
  it('mantém a limpeza existente apenas após rejeição definitiva e consulta sem registro', async () => {
    persistir.mockResolvedValueOnce({ data: null, error: { code: '23514', message: 'restrição' } })
    await expect(finalizarChecklistOnline(input)).resolves.toMatchObject({ ok: false, rolledBack: true })
    expect(limpar).toHaveBeenCalledTimes(1)
  })
  it('não interpreta conflito como rollback definitivo', () => {
    expect(rollbackDefinitivoChecklist({ code: 'P0001', message: 'CHECKLIST_CONFLICT: divergente' })).toBe(false)
  })
})
