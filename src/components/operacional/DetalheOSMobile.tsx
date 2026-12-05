'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { MobileHeader } from '@/components/mobile/MobileHeader'
import { MobileShell } from '@/components/system/mobile/MobileShell'
import { ETAPAS_OS, proximaAcaoOS } from '@/lib/fila-os'
import { PRIORIDADES_CARRETAS } from '@/lib/carretas-impressao'
import { enviarTratativaOS } from '@/lib/tratativa-cliente'
import type { OSDetalhe, StatusOSDetalhe } from '@/types/os-operacional'

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
})
const campo = 'min-h-action w-full rounded-[8px] border border-line-strong bg-white px-3 py-2 text-base text-ink outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/10'

function opcoesTratativa(atual: StatusOSDetalhe): StatusOSDetalhe[] {
  if (atual === 'resolvida') return ['concluida']
  if (atual === 'concluida' || atual === 'cancelada') return []
  const emTratamento: StatusOSDetalhe[] = atual === 'em_execucao' ? ['resolvida'] : []
  return [...emTratamento, 'em_execucao', 'triagem', 'aguardando_peca', 'aguardando_terceiro', 'aguardando_validacao', 'aberta']
}

export function DetalheOSMobile({ dados, voltar }: { dados: OSDetalhe; voltar: string }) {
  const router = useRouter()
  const { ordem, veiculo, modulo, itens, historico, fotosChecklist, podeEditar } = dados
  const opcoes = opcoesTratativa(ordem.status)
  const [status, setStatus] = useState<StatusOSDetalhe | null>(null)
  const proximaEtapa = status && opcoes.includes(status) ? status : opcoes[0]
  const [tratativa, setTratativa] = useState('')
  const [solucao, setSolucao] = useState('')
  const [evidencia, setEvidencia] = useState<File | null>(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const emEnvio = useRef(false)

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (emEnvio.current || !proximaEtapa) return
    emEnvio.current = true
    setEnviando(true)
    setErro('')
    try {
      await enviarTratativaOS({ ordemId: ordem.id, status: proximaEtapa, tratativa, solucao }, evidencia)
      setStatus(null)
      setEvidencia(null)
      setTratativa('')
      setSolucao('')
      router.refresh()
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível registrar a tratativa.')
    } finally {
      setEnviando(false)
      emEnvio.current = false
    }
  }

  const resolvendo = proximaEtapa === 'resolvida'
  const acao = proximaEtapa === 'concluida' ? 'Concluir OS'
    : resolvendo ? 'Resolver com evidência'
    : ordem.status === 'aberta' && proximaEtapa === 'em_execucao' ? 'Iniciar serviço' : 'Registrar tratativa'

  return (
    <MobileShell rotaOrdens={voltar}>
      <MobileHeader title={`OS #${ordem.numero}`} subtitle={modulo.nome} backHref={voltar} />
      <div className="space-y-4 bg-surface-muted p-3 pb-24">
        <section className="trz-workflow-band" aria-label="Contexto da ordem de serviço">
          <div>
            <span className="trz-workflow-label">Etapa atual</span>
            <strong className="trz-workflow-value">{ETAPAS_OS[ordem.status]}</strong>
          </div>
          <div>
            <span className="trz-workflow-label">Responsável</span>
            <strong className="trz-workflow-value">{modulo.nome}</strong>
          </div>
          <div>
            <span className="trz-workflow-label">Próxima ação</span>
            <strong className="trz-workflow-value">
              {podeEditar && opcoes.length > 0
                ? acao
                : !podeEditar && opcoes.length > 0 ? 'Somente consulta' : proximaAcaoOS(ordem.status) ?? 'Nenhuma ação pendente'}
            </strong>
          </div>
        </section>

        <section className="trz-mobile-card overflow-hidden">
          <div className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Veículo</p>
              <h2 className="mt-1 text-xl font-bold tracking-[0.04em] text-ink">{veiculo?.placa ?? 'Placa indisponível'}</h2>
            </div>
            <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-1 text-[10px] font-semibold text-ink-secondary">
              {PRIORIDADES_CARRETAS[ordem.prioridade]}
            </span>
          </div>
          <div className="space-y-2 px-4 py-3">
          <p className="font-semibold text-ink">{ordem.titulo}</p>
          {ordem.descricao && <p className="break-words text-sm leading-relaxed text-ink-secondary">{ordem.descricao}</p>}
          {itens.length > 0 && <ul className="list-disc space-y-1 pl-4 text-sm">
            {itens.map(item => <li key={item.id}>
              {typeof item.metadata.item_nome === 'string' ? item.metadata.item_nome : item.grupo}
              {item.defeito && ` — ${item.defeito}`}
              {item.observacao_abertura && <p>{item.observacao_abertura}</p>}
            </li>)}
          </ul>}
          {ordem.observacao_final && <p className="break-words text-sm text-ink-secondary"><strong className="text-ink">Solução:</strong> {ordem.observacao_final}</p>}
          </div>
        </section>

        <section className="trz-mobile-card space-y-2 p-4">
          <h2 className="font-semibold text-ink">Fotos do checklist</h2>
          {fotosChecklist.length ? <ul className="grid grid-cols-2 gap-3">{fotosChecklist.map((foto, index) =>
            <li key={foto.url}><a className="block min-h-11 break-words text-sm text-navy-700 underline"
              href={foto.url} target="_blank" rel="noreferrer">
              <Image src={foto.url} alt="" width={160} height={120} unoptimized className="mb-1 h-24 w-full rounded object-cover" />
              Abrir foto {index + 1} · {foto.nome}
            </a></li>)}</ul>
            : <p className="text-sm text-ink-muted">Nenhuma foto associada ao item desta OS.</p>}
        </section>

        {podeEditar && opcoes.length > 0 && <form onSubmit={enviar} className="trz-mobile-card p-4">
          <div className="mb-3 border-b border-line-soft pb-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-700">Ação principal</p>
            <h2 className="mt-1 font-semibold text-ink">Registrar tratativa</h2>
          </div>
          <fieldset disabled={enviando} className="space-y-3">
            <label className="grid gap-1">Próxima etapa
              <select className={campo} value={proximaEtapa} onChange={e => setStatus(e.target.value as StatusOSDetalhe)}>
                {opcoes.map(etapa => <option key={etapa} value={etapa}>{ETAPAS_OS[etapa]}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Tratativa realizada
              <textarea className={campo} value={tratativa} onChange={e => setTratativa(e.target.value)} required minLength={3} />
            </label>
            {resolvendo && <>
              <label className="grid gap-1">Solução
                <textarea className={campo} value={solucao} onChange={e => setSolucao(e.target.value)} required minLength={3} />
              </label>
              <label className="grid gap-1">Fotografar evidência
                <input className={campo} type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
                  onChange={e => setEvidencia(e.target.files?.[0] ?? null)} />
              </label>
              <label className="grid gap-1">Anexar evidência
                <input className={campo} type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={e => setEvidencia(e.target.files?.[0] ?? null)} />
              </label>
              {evidencia && <p className="break-words text-sm">Selecionado: {evidencia.name}</p>}
            </>}
            {tratativa.trim().length < 3 || (resolvendo && (!evidencia || solucao.trim().length < 3)) ? (
              <p className="text-sm text-ink-muted">{resolvendo ? 'Informe a tratativa, a solução e anexe a evidência para continuar.' : 'Informe a tratativa com pelo menos três caracteres para continuar.'}</p>
            ) : null}
            <button type="submit" aria-busy={enviando} className="min-h-12 w-full rounded-[8px] bg-navy-700 px-4 font-semibold text-white disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-ink-muted"
              disabled={tratativa.trim().length < 3 || (resolvendo && (!evidencia || solucao.trim().length < 3))}>
              {enviando ? 'Enviando…' : acao}
            </button>
          </fieldset>
          {erro && <p role="alert" className="mt-3 text-sm text-red-700">{erro}</p>}
        </form>}

        <section className="trz-mobile-card space-y-3 p-4">
          <h2 className="font-semibold text-ink">Histórico da OS</h2>
          {historico.length === 0 && <p className="text-sm text-ink-muted">Nenhuma atualização registrada.</p>}
          {historico.map(evento => <article key={evento.id} className="space-y-1 border-t border-line-soft pt-3 text-sm text-ink-secondary">
            <h3 className="font-medium">{ETAPAS_OS[evento.status_novo as StatusOSDetalhe] ?? evento.status_novo}</h3>
            <p>{evento.autor ?? 'Autor indisponível'} · <time dateTime={evento.criado_em}>{dataHora.format(new Date(evento.criado_em))}</time></p>
            {evento.observacao && <p className="break-words">{evento.observacao}</p>}
            {evento.status_novo === 'resolvida' && ordem.evidencia_url &&
              <a className="inline-flex min-h-11 items-center text-navy-700 underline" href={ordem.evidencia_url}
                target="_blank" rel="noreferrer">Abrir evidência da resolução</a>}
          </article>)}
        </section>
      </div>
    </MobileShell>
  )
}
