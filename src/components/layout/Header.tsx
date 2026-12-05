'use client'

import {
  usePathname,
} from 'next/navigation'

import {
  cn,
} from '@/utils'


interface HeaderProps {
  eyebrow?: string
  title: string
  subtitle?: string
  action?: React.ReactNode
  className?: string
}


const AREA_LABEL:
Record<string, string> = {

  dashboard:
    'Visão geral',

  veiculos:
    'Frota / Veículos',

  motoristas:
    'Frota / Motoristas',

  templates:
    'Frota / Templates',

  checklists:
    'Frota / Checklists',

  auditorias:
    'Frota / Auditorias',

  ocorrencias:
    'Frota / Ocorrências',

  documentos:
    'Frota / Documentos',

  frota:
    'Frota / Ordens de Serviço',

  manutencao:
    'Operação / Manutenção',

  rastreamento:
    'Operação / Rastreamento',

  borracharia:
    'Operação / Pneus',

  lavagem:
    'Operação / Lavagem',

  'manutencao-leves': 'Operação / Manutenção de leves',

  abastecimento: 'Operação / Abastecimento',

  'manutencao-carretas':
    'Operação / Carretas',

  'registro-vida':
    'Histórico / Registro de Vida',

  os:
    'Operação / Ordem de Serviço',

  configuracoes:
    'Administração',
}


export function Header({
  eyebrow,
  title,
  subtitle,
  action,
  className,
}: HeaderProps) {

  const pathname =
    usePathname()


  const primeiroSegmento =
    pathname
      .split('/')
      .filter(Boolean)[0] ??
    ''


  const contexto =
    eyebrow ??
    AREA_LABEL[
      primeiroSegmento
    ] ??
    'Tranziran Frota'


  return (
    <header
      className={cn(
        'flex min-h-[104px] shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2',
        'border-b border-line bg-white px-5 py-4 md:px-7',
        className
      )}
    >

      <div className="min-w-0 flex-1">

        <p
          className="
            text-xs
            font-semibold uppercase tracking-wider
            text-ink-muted
          "
        >
          {contexto}
        </p>


        <div
          className="
            mt-1
            flex flex-col
            gap-1
          "
        >

          <h1
            style={{ fontFamily: "'Barlow Condensed', 'Barlow', 'Segoe UI', sans-serif" }}
            className="
              text-[28px] leading-tight
              font-bold
              tracking-[-0.02em]
              text-[#0E2C68]
            "
          >
            {title}
          </h1>


          {
            subtitle &&
            (
              <p
                className="
                  text-sm leading-relaxed
                  text-ink-muted
                "
              >
                {subtitle}
              </p>
            )
          }

        </div>

      </div>


      {action && <div className="flex max-w-full flex-wrap items-center gap-2">{action}</div>}

    </header>
  )
}
