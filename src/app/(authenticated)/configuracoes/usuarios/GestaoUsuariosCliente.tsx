'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { alterarGruposChecklistMobile, alterarSomenteMobile, criarUsuarioGerenciado, type listarGestaoUsuarios } from '@/lib/actions/gestao-usuarios'
import { permissoesPadraoPerfil, type Grant } from '@/lib/user-management-policy'

type Data = Awaited<ReturnType<typeof listarGestaoUsuarios>>
type Action = keyof Pick<Grant, 'pode_visualizar' | 'pode_criar' | 'pode_editar' | 'pode_aprovar' | 'pode_excluir'>
const ACTIONS: { key: Action; label: string }[] = [
  { key: 'pode_visualizar', label: 'Visualizar' }, { key: 'pode_criar', label: 'Criar' },
  { key: 'pode_editar', label: 'Editar' }, { key: 'pode_aprovar', label: 'Aprovar' },
  { key: 'pode_excluir', label: 'Excluir' },
]
const PROFILES = [
  ['coordenador', 'Coordenador', 'Preenche checklists e acompanha as solicitações autorizadas.'],
  ['supervisor', 'Supervisor', 'Preenche checklists e acompanha as solicitações autorizadas.'],
  ['motorista', 'Motorista', 'Preenche os checklists do seu escopo no celular.'],
  ['frota', 'Frota', 'Preenche checklists e trata OS nos módulos operacionais selecionados.'],
  ['manutencao', 'Manutenção', 'Visualiza, atualiza e conclui OS dos módulos operacionais selecionados.'],
  ['auditor', 'Auditor', 'Consulta os módulos selecionados.'],
  ['diretoria', 'Diretoria', 'Consulta os módulos selecionados.'],
  ['gestor', 'Gestor', 'Trata OS e, em Carretas, pode priorizar e imprimir por placa.'],
  ['admin', 'Administrador', 'Administra usuários e acessos com abrangência geral.'],
] as const

export function GestaoUsuariosCliente({ data, mobile = false }: { data: Data; mobile?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('')
  const [profile, setProfile] = useState('coordenador')
  const [profileChecklist, setProfileChecklist] = useState('motorista')
  const [sectorIds, setSectorIds] = useState<string[]>([])
  const [moduleIds, setModuleIds] = useState<string[]>([])
  const [advanced, setAdvanced] = useState(false)
  const [somenteMobile, setSomenteMobile] = useState(false)
  const [mobileGroupIds, setMobileGroupIds] = useState<string[]>([])
  const [editingUser, setEditingUser] = useState<{ id: string; nome: string; mobile: boolean; groupIds: string[] } | null>(null)
  const [grants, setGrants] = useState<Record<string, Grant>>({})
  const availableModules = useMemo(() => data.modules.filter((module) => module.setor_id && sectorIds.includes(module.setor_id)), [data.modules, sectorIds])
  const selectedModules = data.isAdmin ? availableModules.filter((module) => moduleIds.includes(module.id)) : availableModules
  const permissoesSelecionadas = selectedModules.map((module) => ({
    module,
    grant: grants[module.id] ?? grantPadrao(module.id),
  }))
  const visible = data.users.filter((user) => `${user.nome} ${user.email} ${user.perfil}`.toLowerCase().includes(search.toLowerCase()))

  function close() {
    setOpen(false)
    setError('')
  }

  function toggleSector(id: string) {
    setSectorIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
    if (data.isAdmin) {
      const ids = data.modules.filter((module) => module.setor_id === id).map((module) => module.id)
      setModuleIds((current) => sectorIds.includes(id) ? current.filter((item) => !ids.includes(item)) : [...new Set([...current, ...ids])])
    }
  }
  function toggleModule(id: string) {
    setModuleIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }
  function toggleGroup(id: string, editing = false) {
    const setter = editing ? (next: string[]) => setEditingUser((current) => current ? { ...current, groupIds: next } : null) : setMobileGroupIds
    const current = editing ? editingUser?.groupIds ?? [] : mobileGroupIds
    setter(current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }
  function grantPadrao(id: string) {
    return permissoesPadraoPerfil(profile, availableModules.find((module) => module.id === id)?.codigo, id)
  }
  function updateGrant(id: string, action: Action, checked: boolean) {
    setGrants((current) => {
      const previous = current[id] ?? grantPadrao(id)
      const next = { ...previous, [action]: checked }
      if (action === 'pode_visualizar' && !checked) {
        next.pode_criar = next.pode_editar = next.pode_aprovar = next.pode_excluir = false
      } else if (action !== 'pode_visualizar' && checked) next.pode_visualizar = true
      next.ativo = next.pode_visualizar
      return { ...current, [id]: next }
    })
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await criarUsuarioGerenciado(somenteMobile
        ? { nome, email, somenteMobile: true, checklistGroupIds: mobileGroupIds,
          ...(data.isAdmin ? { perfil: profileChecklist } : {}) }
        : {
          nome, email, setorIds: sectorIds, somenteMobile: false,
          ...(data.isAdmin ? {
            perfil: profile,
            moduloIds: moduleIds.filter((id) => availableModules.some((module) => module.id === id)),
            permissoes: advanced ? permissoesSelecionadas.map(({ grant }) => grant) : undefined,
          } : {}),
        })
      close()
      setStatus(`Convite de boas-vindas enviado para ${email}.`)
      setNome(''); setEmail(''); setSectorIds([]); setModuleIds([]); setGrants({}); setSomenteMobile(false); setMobileGroupIds([])
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível criar o usuário.')
    } finally { setBusy(false) }
  }

  async function saveMobileMode() {
    if (!editingUser) return
    setBusy(true)
    setError('')
    try {
      if (editingUser.mobile) await alterarGruposChecklistMobile(editingUser.id, editingUser.groupIds)
      else await alterarSomenteMobile(editingUser.id, false)
      setEditingUser(null)
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível alterar o modo MOBILE.')
    } finally { setBusy(false) }
  }

  return <div className="space-y-5 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Usuários</h2><p className="text-sm text-slate-500">Acessos limitados aos seus setores e módulos.</p></div>
      <div className="flex gap-2">
        {data.isAdmin && !mobile && <Link href="/configuracoes/usuarios/acessos" className="rounded-lg border px-3 py-2 text-sm">Editar acessos existentes</Link>}
        <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white">+ Novo usuário</button>
      </div>
    </div>
    {status && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{status}</p>}
    <input aria-label="Buscar usuários" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar usuário" className="w-full rounded-lg border p-3 text-sm" />
    <div className="space-y-2 rounded-xl border bg-white p-3"><h3 className="font-medium">Acesso de usuários existentes</h3>{visible.map((user) => <div key={user.user_id} className="flex items-center justify-between gap-3 border-t py-2 text-sm"><span>{user.nome} — {user.somente_mobile ? 'Grupos de checklist' : 'Setores e módulos'}</span><button type="button" disabled={user.user_id === data.currentUserId || !user.ativo || (!data.isAdmin && !user.somente_mobile)} onClick={() => { setError(''); setEditingUser({ id: user.user_id, nome: user.nome, mobile: user.somente_mobile, groupIds: user.checklistGroupIds }) }} className="shrink-0 text-blue-700 disabled:text-slate-400">Editar</button></div>)}</div>
    {editingUser && <div role="dialog" aria-modal="true" aria-label="Editar MOBILE" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:items-center"><div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5"><h3 className="text-lg font-semibold">Modo de acesso de {editingUser.nome}</h3><label className="flex gap-2 text-sm"><input type="checkbox" checked={editingUser.mobile} disabled={!data.isAdmin} onChange={(event) => setEditingUser({ ...editingUser, mobile: event.target.checked })} />Configurar por grupos de checklist</label>{editingUser.mobile && <fieldset className="space-y-2 rounded-lg border p-3"><legend className="text-sm font-medium">Acesso aos checklists</legend>{data.mobileChecklistGroups.map((group) => <label key={group.id} className="flex gap-2 text-sm"><input type="checkbox" checked={editingUser.groupIds.includes(group.id)} onChange={() => toggleGroup(group.id, true)} /><span>{group.label}<small className="block text-slate-500">{group.description}</small></span></label>)}</fieldset>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingUser(null)} className="rounded-lg border px-4 py-2">Cancelar</button><button type="button" disabled={busy || (editingUser.mobile && editingUser.groupIds.length === 0)} onClick={saveMobileMode} className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Salvar</button></div></div></div>}
    <div className="overflow-x-auto rounded-xl border bg-white">
      <table className="min-w-[720px] w-full text-left text-sm"><thead className="bg-slate-50"><tr>{['Nome', 'E-mail', 'Perfil', 'Setor(es)', 'Status', 'Último acesso', 'Situação'].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead>
        <tbody>{visible.map((user) => <tr key={user.user_id} className="border-t"><td className="p-3">{user.nome}</td><td className="p-3">{user.email}</td><td className="p-3">{user.perfil}</td><td className="p-3">{user.sectorIds.map((id) => data.sectors.find((sector) => sector.id === id)?.nome).filter(Boolean).join(', ') || '—'}</td><td className="p-3">{user.ativo ? 'Ativo' : 'Inativo'}</td><td className="p-3">{user.lastAccess ?? 'Não disponível'}</td><td className="p-3">{user.ativo ? 'Ativo' : 'Inativo'}</td></tr>)}</tbody>
      </table>
      {visible.length === 0 && <p className="p-5 text-sm text-slate-500">Nenhum usuário neste escopo.</p>}
    </div>
    {open && <div role="dialog" aria-modal="true" aria-label="Novo usuário" className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 sm:p-8">
      <form onSubmit={submit} className="mx-auto max-w-2xl space-y-4 rounded-xl bg-white p-5 shadow-lg">
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={somenteMobile} onChange={(event) => setSomenteMobile(event.target.checked)} />Configurar por grupos de checklist</label>
        <div className="flex justify-between"><h3 className="text-lg font-semibold">Novo usuário</h3><button type="button" onClick={close} aria-label="Fechar">✕</button></div>
        <label className="block text-sm">Nome completo<input required value={nome} onChange={(event) => setNome(event.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
        <label className="block text-sm">E-mail<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
        <p className="text-sm text-slate-600">O usuário recebe um e-mail de boas-vindas para definir a senha no primeiro acesso.</p>
        {somenteMobile ? <fieldset className="rounded-lg border p-3"><legend className="px-1 text-sm font-medium">Acesso aos checklists</legend>
          {data.isAdmin && <label className="mb-3 block text-sm">Perfil<select value={profileChecklist}
            onChange={event => setProfileChecklist(event.target.value)} className="mt-1 w-full rounded-lg border p-2">
            <option value="motorista">Motorista</option><option value="coordenador">Coordenador</option><option value="supervisor">Supervisor</option>
          </select></label>}
          <div className="grid gap-3">{data.mobileChecklistGroups.map((group) => <label key={group.id} className="flex gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={mobileGroupIds.includes(group.id)} onChange={() => toggleGroup(group.id)} /><span><strong>{group.label}</strong><small className="block text-slate-500">{group.description}</small></span></label>)}</div>{data.mobileChecklistGroups.length === 0 && <p className="text-sm text-amber-700">Nenhum grupo disponível no seu escopo.</p>}</fieldset> : <>
          {data.isAdmin && <label className="block text-sm">Perfil<select value={profile} onChange={(event) => { setProfile(event.target.value); setGrants({}) }} className="mt-1 w-full rounded-lg border p-2">{PROFILES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
          {data.isAdmin && <p className="text-sm text-slate-600">{PROFILES.find(([id]) => id === profile)?.[2]}</p>}
          {data.isAdmin && data.mobileChecklistGroups.length > 0 && ['coordenador', 'supervisor', 'motorista'].includes(profile) && (
            <button type="button" className="text-sm font-medium text-blue-700 underline" onClick={() => {
              setProfileChecklist(profile)
              setSomenteMobile(true)
            }}>Selecionar os grupos de veículos do checklist</button>
          )}
          {data.isAdmin && ['admin', 'gestor'].includes(profile) && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Este perfil possui acesso transversal em regras existentes do banco. Use apenas quando essa abrangência for intencional.</p>}
          {!data.isAdmin && <p className="text-sm text-slate-600">Novas contas recebem o perfil coordenador; os acessos efetivos ficam limitados aos setores e permissões herdados.</p>}
          <fieldset className="rounded-lg border p-3"><legend className="px-1 text-sm font-medium">Setores permitidos</legend><div className="grid gap-2 sm:grid-cols-2">{data.sectors.map((sector) => <label key={sector.id} className="flex gap-2 text-sm"><input type="checkbox" checked={sectorIds.includes(sector.id)} onChange={() => toggleSector(sector.id)} />{sector.nome}</label>)}</div></fieldset>
          {data.isAdmin && <fieldset className="rounded-lg border p-3"><legend className="px-1 text-sm font-medium">Módulos dos setores selecionados</legend><div className="grid gap-2 sm:grid-cols-2">{availableModules.map((module) => <label key={module.id} className="flex gap-2 text-sm"><input type="checkbox" checked={moduleIds.includes(module.id)} onChange={() => toggleModule(module.id)} />{module.nome}</label>)}</div></fieldset>}
          {!data.isAdmin && <p className="text-sm text-slate-600">Módulos herdados: {availableModules.map((module) => module.nome).join(', ') || 'nenhum'}</p>}
          {data.isAdmin && <label className="flex gap-2 text-sm"><input type="checkbox" checked={advanced} onChange={(event) => setAdvanced(event.target.checked)} />Configuração avançada de módulos</label>}
          {data.isAdmin && advanced && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-sm">
                <thead>
                  <tr>
                    <th className="text-left">Módulo</th>
                    {ACTIONS.map(({ key, label }) => <th key={key}>{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {permissoesSelecionadas.map(({ module, grant }) => (
                    <tr key={module.id}>
                      <td>{module.nome}</td>
                      {ACTIONS.map(({ key, label }) => (
                        <td key={key} className="text-center">
                          <input
                            type="checkbox"
                            aria-label={`${label} ${module.nome}`}
                            checked={grant[key]}
                            onChange={(event) => updateGrant(module.id, key, event.target.checked)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={close} className="rounded-lg border px-4 py-2">Cancelar</button><button disabled={busy || (somenteMobile && mobileGroupIds.length === 0)} className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{busy ? 'Enviando…' : 'Criar e enviar convite'}</button></div>
      </form>
    </div>}
  </div>
}
