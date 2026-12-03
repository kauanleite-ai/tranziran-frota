import { beforeEach, describe, expect, it, vi } from 'vitest'
import { finalizarChecklistOnline, type FinalizarChecklistInput } from '@/lib/actions/checklists'

const { configuracao, persistir } = vi.hoisted(() => ({
  configuracao: { perfil: 'carreta_p4' },
  persistir: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/email/os', () => ({ notificarOrdensCriadasDoChecklist: vi.fn() }))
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
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
    rpc: async (nome: string, args: unknown) => {
      if (nome === 'persistir_finalizacao_checklist') return persistir(args)
      if (nome === 'fotos_checklist_revertido') return { data: [], error: null }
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
