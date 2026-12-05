'use client'

import {
  useMemo,
  useState,
} from 'react'

import {
  Check,
  CheckCircle2,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'

import {
  criarUsuario,
  salvarAcessosUsuario,
  type DadosUsuariosAcessos,
  type ModuloAcesso,
  type PermissaoModuloUsuario,
  type UsuarioAcesso,
} from '@/lib/actions/usuarios-acessos'

type Props = {
  dados: DadosUsuariosAcessos
  editorOnly?: boolean
}

type CampoPermissao =
  | 'pode_visualizar'
  | 'pode_criar'
  | 'pode_editar'
  | 'pode_aprovar'
  | 'pode_excluir'

const PERFIL_LABEL: Record<
  string,
  string
> = {
  admin:
    'Administrador',

  diretoria:
    'Diretoria',

  gestor:
    'Gestor',

  coordenador:
    'Coordenador',

  supervisor:
    'Supervisor',

  motorista:
    'Motorista',

  /*
    Perfis legados.
    Permanecem apenas para exibir
    usuários antigos até serem revisados.
  */
  frota:
    'Frota · legado',

  manutencao:
    'Manutenção · legado',

  auditor:
    'Auditor · legado',
}

function permissoesIniciais(
  usuario: UsuarioAcesso,
  modulos: ModuloAcesso[]
) {
  const existentes =
    new Map(
      usuario.permissoes.map(
        (permissao) => [
          permissao.modulo_id,
          permissao,
        ]
      )
    )

  return modulos.map(
    (modulo): PermissaoModuloUsuario => {
      const atual =
        existentes.get(
          modulo.id
        )

      return {
        modulo_id:
          modulo.id,

        pode_visualizar:
          Boolean(
            atual?.ativo &&
            atual?.pode_visualizar
          ),

        pode_criar:
          Boolean(
            atual?.ativo &&
            atual?.pode_criar
          ),

        pode_editar:
          Boolean(
            atual?.ativo &&
            atual?.pode_editar
          ),

        pode_aprovar:
          Boolean(
            atual?.ativo &&
            atual?.pode_aprovar
          ),

        pode_excluir:
          Boolean(
            atual?.ativo &&
            atual?.pode_excluir
          ),

        ativo:
          Boolean(
            atual?.ativo
          ),
      }
    }
  )
}

function PermissaoCheckbox({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean
  disabled?: boolean
  label: string
  onChange: (
    checked: boolean
  ) => void
}) {
  return (
    <label
      className={[
        'inline-flex items-center justify-center',
        disabled
          ? 'cursor-not-allowed opacity-50'
          : 'cursor-pointer',
      ].join(' ')}
      title={label}
    >
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) =>
          onChange(
            event.target.checked
          )
        }
        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
      />
    </label>
  )
}

function EditorUsuario({
  usuario,
  modulos,
  usuarioAtualId,
}: {
  usuario: UsuarioAcesso
  modulos: ModuloAcesso[]
  usuarioAtualId: string
}) {
  const router =
    useRouter()

  const {
    success,
    error: toastError,
  } =
    useToast()

  const [ativo, setAtivo] =
    useState(
      usuario.ativo
    )

  const [
    perfil,
    setPerfil,
  ] =
    useState(
      usuario.perfil
    )

  const [
    permissoes,
    setPermissoes,
  ] =
    useState<
      PermissaoModuloUsuario[]
    >(
      () =>
        permissoesIniciais(
          usuario,
          modulos
        )
    )

  const [
    salvando,
    setSalvando,
  ] =
    useState(false)

  const ehAdmin =
    usuario.perfil ===
    'admin'

  const ehProprioUsuario =
    usuario.user_id ===
    usuarioAtualId

  function alterarPermissao(
    moduloId: string,
    campo: CampoPermissao,
    valor: boolean
  ) {
    setPermissoes(
      (atuais) =>
        atuais.map(
          (permissao) => {
            if (
              permissao.modulo_id !==
              moduloId
            ) {
              return permissao
            }

            /*
              Tirou VISUALIZAR:
              remove todas as ações.
            */
            if (
              campo ===
                'pode_visualizar' &&
              valor === false
            ) {
              return {
                ...permissao,
                pode_visualizar:
                  false,
                pode_criar:
                  false,
                pode_editar:
                  false,
                pode_aprovar:
                  false,
                pode_excluir:
                  false,
                ativo:
                  false,
              }
            }

            const proxima = {
              ...permissao,
              [campo]:
                valor,
            }

            /*
              Marcou uma ação:
              visualizar é obrigatório.
            */
            if (
              campo !==
                'pode_visualizar' &&
              valor
            ) {
              proxima.pode_visualizar =
                true
            }

            proxima.ativo =
              proxima.pode_visualizar

            return proxima
          }
        )
    )
  }

  async function salvar() {
    setSalvando(true)

    try {
      await salvarAcessosUsuario({
        user_id:
          usuario.user_id,

        ativo,

        perfil,

        permissoes,
      })

      success(
        'Acessos atualizados com sucesso.'
      )

      router.refresh()
    } catch (erro) {
      toastError(
        erro instanceof Error
          ? erro.message
          : 'Erro ao salvar acessos.'
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold text-slate-950">
                  {usuario.nome}
                </h2>

                {ehProprioUsuario && (
                  <Badge variant="blue">
                    Sua conta
                  </Badge>
                )}
              </div>

              <p className="mt-1 text-sm text-slate-500">
                {usuario.email}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge variant="gray">
                  {PERFIL_LABEL[
                    perfil
                  ] ??
                    perfil}
                </Badge>

                {ativo ? (
                  <Badge variant="green">
                    Ativo
                  </Badge>
                ) : (
                  <Badge variant="gray">
                    Inativo
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!ehAdmin && (
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <span>Perfil</span>

                  <select
                    value={perfil}
                    onChange={(event) =>
                      setPerfil(
                        event.target.value
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="diretoria">
                      Diretoria
                    </option>

                    <option value="gestor">
                      Gestor
                    </option>

                    <option value="coordenador">
                      Coordenador
                    </option>

                    <option value="supervisor">
                      Supervisor
                    </option>

                    <option value="motorista">
                      Motorista
                    </option>
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={ativo}
                  disabled={
                    ehProprioUsuario
                  }
                  onChange={(event) =>
                    setAtivo(
                      event.target.checked
                    )
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />

                Usuário ativo
              </label>

              <Button
                onClick={salvar}
                loading={salvando}
              >
                <Check className="h-4 w-4" />
                Salvar
              </Button>
            </div>
          </div>
        </div>

        {ehAdmin ? (
          <div className="p-6">
            <div className="flex items-start gap-4 rounded-xl border border-blue-100 bg-blue-50/70 p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>

              <div>
                <h3 className="font-semibold text-slate-950">
                  Administrador geral
                </h3>

                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                  O administrador recebe automaticamente todos os módulos ativos do sistema.
                  A matriz granular não é aplicada a este perfil.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="px-6 py-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <KeyRound className="h-5 w-5" />
                </div>

                <div>
                  <h3 className="font-semibold text-slate-950">
                    Permissões por módulo
                  </h3>

                  <p className="text-sm text-slate-500">
                    Defina exatamente o que este usuário pode visualizar ou alterar.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border-t border-slate-100">
              <table className="w-full min-w-[860px]">
                <thead>
                  <tr className="bg-slate-50 text-left">
                    <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Módulo
                    </th>

                    <th className="w-24 px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Ver
                    </th>

                    <th className="w-24 px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Criar
                    </th>

                    <th className="w-24 px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Editar
                    </th>

                    <th className="w-24 px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Aprovar
                    </th>

                    <th className="w-24 px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Excluir
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {modulos.map(
                    (modulo) => {
                      const permissao =
                        permissoes.find(
                          (item) =>
                            item.modulo_id ===
                            modulo.id
                        )

                      if (
                        !permissao
                      ) {
                        return null
                      }

                      return (
                        <tr
                          key={modulo.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-6 py-4">
                            <div className="font-medium text-slate-900">
                              {modulo.nome}
                            </div>

                            {modulo.descricao && (
                              <div className="mt-0.5 text-xs text-slate-500">
                                {modulo.descricao}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-4 text-center">
                            <PermissaoCheckbox
                              label={`Visualizar ${modulo.nome}`}
                              checked={
                                permissao.pode_visualizar
                              }
                              onChange={(valor) =>
                                alterarPermissao(
                                  modulo.id,
                                  'pode_visualizar',
                                  valor
                                )
                              }
                            />
                          </td>

                          <td className="px-3 py-4 text-center">
                            <PermissaoCheckbox
                              label={`Criar em ${modulo.nome}`}
                              checked={
                                permissao.pode_criar
                              }
                              onChange={(valor) =>
                                alterarPermissao(
                                  modulo.id,
                                  'pode_criar',
                                  valor
                                )
                              }
                            />
                          </td>

                          <td className="px-3 py-4 text-center">
                            <PermissaoCheckbox
                              label={`Editar em ${modulo.nome}`}
                              checked={
                                permissao.pode_editar
                              }
                              onChange={(valor) =>
                                alterarPermissao(
                                  modulo.id,
                                  'pode_editar',
                                  valor
                                )
                              }
                            />
                          </td>

                          <td className="px-3 py-4 text-center">
                            <PermissaoCheckbox
                              label={`Aprovar em ${modulo.nome}`}
                              checked={
                                permissao.pode_aprovar
                              }
                              onChange={(valor) =>
                                alterarPermissao(
                                  modulo.id,
                                  'pode_aprovar',
                                  valor
                                )
                              }
                            />
                          </td>

                          <td className="px-3 py-4 text-center">
                            <PermissaoCheckbox
                              label={`Excluir em ${modulo.nome}`}
                              checked={
                                permissao.pode_excluir
                              }
                              onChange={(valor) =>
                                alterarPermissao(
                                  modulo.id,
                                  'pode_excluir',
                                  valor
                                )
                              }
                            />
                          </td>
                        </tr>
                      )
                    }
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function UsuariosAcessosCliente({
  dados,
  editorOnly = false,
}: Props) {
  const router =
    useRouter()

  const {
    success,
    error: toastError,
  } =
    useToast()

  const [
    modalNovoUsuario,
    setModalNovoUsuario,
  ] =
    useState(false)

  const [
    criandoUsuario,
    setCriandoUsuario,
  ] =
    useState(false)

  const [
    novoUsuario,
    setNovoUsuario,
  ] =
    useState({
      nome: '',
      email: '',
      senha: '',
      perfil: 'motorista',
    })

  const [
    busca,
    setBusca,
  ] =
    useState('')

  const [
    selecionadoId,
    setSelecionadoId,
  ] =
    useState(
      dados.usuarios[0]?.user_id ??
        ''
    )

  async function handleCriarUsuario() {
    setCriandoUsuario(true)

    try {
      await criarUsuario({
        nome:
          novoUsuario.nome,

        email:
          novoUsuario.email,

        senha:
          novoUsuario.senha,

        perfil:
          novoUsuario.perfil as
            | 'diretoria'
            | 'gestor'
            | 'coordenador'
            | 'motorista',
      })

      success(
        'Usuário criado com sucesso.'
      )

      setModalNovoUsuario(false)

      setNovoUsuario({
        nome: '',
        email: '',
        senha: '',
        perfil: 'motorista',
      })

      router.refresh()
    } catch (erro) {
      toastError(
        erro instanceof Error
          ? erro.message
          : 'Erro ao criar usuário.'
      )
    } finally {
      setCriandoUsuario(false)
    }
  }

  const usuariosFiltrados =
    useMemo(
      () => {
        const termo =
          busca
            .trim()
            .toLowerCase()

        if (!termo) {
          return dados.usuarios
        }

        return dados.usuarios.filter(
          (usuario) =>
            usuario.nome
              .toLowerCase()
              .includes(termo) ||
            usuario.email
              .toLowerCase()
              .includes(termo) ||
            usuario.perfil
              .toLowerCase()
              .includes(termo)
        )
      },
      [
        busca,
        dados.usuarios,
      ]
    )

  const usuarioSelecionado =
    dados.usuarios.find(
      (usuario) =>
        usuario.user_id ===
        selecionadoId
    ) ??
    dados.usuarios[0] ??
    null

  return (
    <div className="flex-1 p-6">
      <div className="grid min-w-0 gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-4">
              <div className="flex items-center gap-2">
                <UserRound className="h-5 w-5 text-slate-500" />

                <div>
                  <h2 className="font-semibold text-slate-950">
                    Usuários
                  </h2>

                  <p className="text-xs text-slate-500">
                    {dados.usuarios.length} cadastrado(s)
                  </p>
                </div>
              </div>

              {!editorOnly && <Button
                size="sm"
                onClick={() =>
                  setModalNovoUsuario(true)
                }
                className="mt-4 w-full"
              >
                <Plus className="h-4 w-4" />
                Novo usuário
              </Button>}

              <div className="relative mt-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                <input
                  value={busca}
                  onChange={(event) =>
                    setBusca(
                      event.target.value
                    )
                  }
                  placeholder="Buscar usuário..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="max-h-[calc(100vh-260px)] overflow-y-auto p-2">
              {usuariosFiltrados.length ===
              0 ? (
                <div className="px-3 py-8 text-center text-sm text-slate-400">
                  Nenhum usuário encontrado.
                </div>
              ) : (
                usuariosFiltrados.map(
                  (usuario) => {
                    const selecionado =
                      usuario.user_id ===
                      usuarioSelecionado?.user_id

                    return (
                      <button
                        key={usuario.user_id}
                        type="button"
                        aria-pressed={selecionado}
                        onClick={() =>
                          setSelecionadoId(
                            usuario.user_id
                          )
                        }
                        className={[
                          'mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition',
                          selecionado
                            ? 'bg-blue-50 ring-1 ring-blue-100'
                            : 'hover:bg-slate-50',
                        ].join(' ')}
                      >
                        <div
                          className={[
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                            selecionado
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600',
                          ].join(' ')}
                        >
                          {usuario.nome
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-900">
                            {usuario.nome}
                          </div>

                          <div className="mt-0.5 truncate text-xs text-slate-500">
                            {PERFIL_LABEL[
                              usuario.perfil
                            ] ??
                              usuario.perfil}
                          </div>
                        </div>

                        {usuario.ativo ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-slate-300" />
                        )}
                      </button>
                    )
                  }
                )
              )}
            </div>
          </div>
        </aside>

        {usuarioSelecionado ? (
          <EditorUsuario
            key={
              usuarioSelecionado.user_id
            }
            usuario={
              usuarioSelecionado
            }
            modulos={
              dados.modulos
            }
            usuarioAtualId={
              dados.usuarioAtualId
            }
          />
        ) : (
          <div className="flex min-h-80 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white">
            <div className="text-center">
              <UserRound className="mx-auto h-8 w-8 text-slate-300" />

              <p className="mt-2 text-sm text-slate-500">
                Nenhum usuário cadastrado.
              </p>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalNovoUsuario}
        onClose={() =>
          setModalNovoUsuario(false)
        }
        title="Novo usuário"
        size="sm"
      >
        <div className="space-y-4">
          <Input
            label="Nome"
            value={novoUsuario.nome}
            onChange={(event) =>
              setNovoUsuario(
                (atual) => ({
                  ...atual,
                  nome:
                    event.target.value,
                })
              )
            }
            placeholder="Nome completo"
            required
          />

          <Input
            label="E-mail"
            type="email"
            value={novoUsuario.email}
            onChange={(event) =>
              setNovoUsuario(
                (atual) => ({
                  ...atual,
                  email:
                    event.target.value,
                })
              )
            }
            placeholder="usuario@tranziran.com"
            required
          />

          <Input
            label="Senha temporária"
            type="password"
            value={novoUsuario.senha}
            onChange={(event) =>
              setNovoUsuario(
                (atual) => ({
                  ...atual,
                  senha:
                    event.target.value,
                })
              )
            }
            placeholder="Mínimo de 8 caracteres"
            required
          />

          <Select
            label="Perfil"
            value={novoUsuario.perfil}
            onChange={(event) =>
              setNovoUsuario(
                (atual) => ({
                  ...atual,
                  perfil:
                    event.target.value,
                })
              )
            }
            options={[
              {
                value: 'diretoria',
                label: 'Diretoria',
              },
              {
                value: 'gestor',
                label: 'Gestor',
              },
              {
                value: 'coordenador',
                label: 'Coordenador',
              },
              {
                value: 'motorista',
                label: 'Motorista',
              },
            ]}
          />

          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
            O usuário será criado no Supabase Auth e cadastrado automaticamente no sistema.
            Depois você poderá ajustar os módulos e permissões pela matriz de acessos.
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button
              variant="outline"
              onClick={() =>
                setModalNovoUsuario(false)
              }
              disabled={criandoUsuario}
            >
              Cancelar
            </Button>

            <Button
              onClick={handleCriarUsuario}
              loading={criandoUsuario}
            >
              <Plus className="h-4 w-4" />
              Criar usuário
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
