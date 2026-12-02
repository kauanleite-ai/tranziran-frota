import { describe, expect, it, vi } from 'vitest'

import { concluirConvite, montarLinkConvite, validarSenhaInicial } from '@/lib/primeiro-acesso'
import { permissoesPadraoPerfil } from '@/lib/user-management-policy'

describe('primeiro acesso por convite', () => {
  it('mantém o token no fragmento e usa a origem configurada', () => {
    expect(montarLinkConvite('https://erp.example', 'abc123')).toBe('https://erp.example/primeiro-acesso#token=abc123')
  })

  it('exige confirmação e senha válida antes de consumir o convite', async () => {
    const verificar = vi.fn()
    const atualizar = vi.fn()
    expect(validarSenhaInicial('curta', 'curta')).toBeTruthy()
    expect(await concluirConvite({ token: 'token', senha: 'Tranziran1234', confirmar: 'outra' }, { verificar, atualizar })).toMatchObject({ ok: false })
    expect(verificar).not.toHaveBeenCalled()
    expect(atualizar).not.toHaveBeenCalled()
  })

  it('atualiza a senha só após um convite válido', async () => {
    const verificar = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const atualizar = vi.fn().mockResolvedValue(true)
    const input = { token: 'token', senha: 'Tranziran1234', confirmar: 'Tranziran1234' }
    expect(await concluirConvite(input, { verificar, atualizar })).toMatchObject({ ok: false })
    expect(atualizar).not.toHaveBeenCalled()
    expect(await concluirConvite(input, { verificar, atualizar })).toEqual({ ok: true })
    expect(atualizar).toHaveBeenCalledWith(input.senha)
  })
})

describe('permissões padrão do cadastro', () => {
  it('coordenação e supervisão preenchem o checklist sem editar ou aprovar OS', () => {
    for (const perfil of ['coordenador', 'supervisor']) {
      expect(permissoesPadraoPerfil(perfil, 'checklist', 'm')).toMatchObject({ pode_criar: true, pode_editar: false, pode_aprovar: false })
      expect(permissoesPadraoPerfil(perfil, 'manutencao_carretas', 'm')).toMatchObject({ pode_visualizar: true, pode_criar: false, pode_editar: false, pode_aprovar: false })
    }
  })

  it('separa tratativa da oficina da prioridade na gestão e mantém auditoria em leitura', () => {
    expect(permissoesPadraoPerfil('manutencao', 'manutencao_carretas', 'm')).toMatchObject({ pode_editar: true, pode_aprovar: false })
    expect(permissoesPadraoPerfil('gestor', 'manutencao_carretas', 'm')).toMatchObject({ pode_editar: true, pode_aprovar: true })
    expect(permissoesPadraoPerfil('auditor', 'manutencao_carretas', 'm')).toMatchObject({ pode_editar: false, pode_aprovar: false, pode_excluir: false })
  })
})
