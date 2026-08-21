import {
  AlertTriangle,
  CheckCircle2,
  FileText,
} from 'lucide-react'

import type {
  DocumentoChecklistCentral,
  StatusDocumentoChecklistCentral,
} from '@/types/checklist-documentos'


function statusVisual(
  status:
    StatusDocumentoChecklistCentral
) {
  switch (status) {
    case 'em_dia':
      return {
        label: 'Em dia',
        classes:
          'border-emerald-200 bg-emerald-50 text-emerald-700',
      }

    case 'vencido':
      return {
        label: 'Vencido',
        classes:
          'border-red-200 bg-red-50 text-red-700',
      }

    case 'critico':
      return {
        label: 'Vencimento crítico',
        classes:
          'border-red-200 bg-red-50 text-red-700',
      }

    case 'vencendo':
      return {
        label: 'Vencendo',
        classes:
          'border-amber-200 bg-amber-50 text-amber-700',
      }

    case 'atencao':
      return {
        label: 'Atenção',
        classes:
          'border-amber-200 bg-amber-50 text-amber-700',
      }

    case 'validade_nao_informada':
      return {
        label: 'Validade não informada',
        classes:
          'border-amber-200 bg-amber-50 text-amber-700',
      }

    case 'nao_cadastrado':
      return {
        label: 'Não cadastrado',
        classes:
          'border-red-200 bg-red-50 text-red-700',
      }

    case 'entidade_nao_informada':
      return {
        label: 'Verificação no fechamento',
        classes:
          'border-slate-200 bg-slate-100 text-slate-600',
      }
  }
}


function formatarData(
  valor:
    string |
    null
) {
  if (!valor) {
    return 'Sem validade informada'
  }

  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      dateStyle: 'short',
      timeZone:
        'America/Sao_Paulo',
    }
  ).format(
    new Date(
      `${valor}T12:00:00`
    )
  )
}


export function ChecklistDocumentoCentralCard({
  itemNome,
  itemDescricao,
  documento,
  numero,
  total,
  pendenciasHistoricas = 0,
}: {
  itemNome: string

  itemDescricao?:
    string |
    null

  documento:
    DocumentoChecklistCentral

  numero?:
    number

  total?:
    number

  pendenciasHistoricas?:
    number
}) {
  const visual =
    statusVisual(
      documento.status_resumo
    )


  const aguardandoMotorista =
    documento.entidade_origem ===
      'motorista' &&
    documento.entidade_id ===
      null


  return (
    <article className="rounded-[10px] border border-line bg-white p-4">

      <div className="flex items-start gap-3">

        <div
          className={
            documento.regular
              ? 'grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-emerald-50 text-emerald-700'
              : 'grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-slate-100 text-slate-600'
          }
        >
          {
            documento.regular
              ? (
                  <CheckCircle2 className="h-4 w-4" />
                )
              : (
                  <FileText className="h-4 w-4" />
                )
          }
        </div>


        <div className="min-w-0 flex-1">

          <div className="flex flex-wrap items-center gap-2">

            {
              numero !== undefined &&
              total !== undefined && (
                <span className="text-[10px] font-semibold tabular text-ink-faint">
                  {numero}/{total}
                </span>
              )
            }


            <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-blue-700">
              Central de Documentos
            </span>

          </div>


          <h3 className="mt-1 text-sm font-semibold text-ink">
            {itemNome}
          </h3>


          {
            itemDescricao && (
              <p className="mt-0.5 text-[11px] leading-4 text-ink-muted">
                {itemDescricao}
              </p>
            )
          }


          <div className="mt-2">

            <span
              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${visual.classes}`}
            >
              {visual.label}
            </span>

          </div>

        </div>

      </div>


      {
        aguardandoMotorista && (
          <div className="mt-3 rounded-[8px] border border-slate-200 bg-slate-50 px-3 py-2">

            <p className="text-[11px] leading-4 text-slate-600">
              Este documento pertence ao motorista. A Central será revalidada no fechamento usando o motorista selecionado para este checklist.
            </p>

          </div>
        )
      }


      {
        documento.status_resumo ===
          'nao_cadastrado' && (
          <div className="mt-3 flex gap-2 rounded-[8px] border border-red-200 bg-red-50 px-3 py-2">

            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

            <p className="text-[11px] leading-4 text-red-800">
              Nenhum documento compatível foi localizado na Central. A regularização deve ser feita na Central de Documentos, não neste checklist.
            </p>

          </div>
        )
      }


      {
        documento.documentos.length >
          0 && (
          <div className="mt-3 divide-y divide-line-soft overflow-hidden rounded-[8px] border border-line">

            {
              documento.documentos.map(
                (registro) => (
                  <div
                    key={registro.id}
                    className="px-3 py-2.5"
                  >

                    <div className="flex items-start justify-between gap-3">

                      <div className="min-w-0">

                        <p className="truncate text-xs font-semibold text-ink">
                          {registro.tipo_nome}
                        </p>


                        {
                          registro.numero && (
                            <p className="mt-0.5 text-[10px] tabular text-ink-muted">
                              Nº {registro.numero}
                            </p>
                          )
                        }

                      </div>


                      <p className="shrink-0 text-[10px] tabular text-ink-faint">
                        {
                          formatarData(
                            registro.data_validade
                          )
                        }
                      </p>

                    </div>

                  </div>
                )
              )
            }

          </div>
        )
      }


      {
        pendenciasHistoricas >
          0 && (
          <div className="mt-3 rounded-[8px] border border-blue-200 bg-blue-50 px-3 py-2">

            <p className="text-[11px] leading-4 text-blue-900">
              Há {pendenciasHistoricas} pendência(s) histórica(s) vinculada(s) a este item. Elas permanecem no histórico/OS original e não são recriadas por esta verificação documental.
            </p>

          </div>
        )
      }


      <p className="mt-3 text-[10px] leading-4 text-ink-faint">
        Verificação automática. Nenhuma resposta OK/NOK é gravada para este item.
      </p>

    </article>
  )
}