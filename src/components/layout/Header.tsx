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
        'flex min-h-[76px] shrink-0 items-center justify-between gap-5',
        'border-b border-line bg-white px-5 md:px-7',
        className
      )}
    >

      <div className="min-w-0 py-3">

        <p
          className="
            truncate
            text-xs
            font-semibold
            text-ink-muted
          "
        >
          {contexto}
        </p>


        <div
          className="
            mt-0.5
            flex items-baseline
            gap-3
          "
        >

          <h1
            className="
              truncate
              text-2xl
              font-bold
              tracking-[-0.02em]
              text-ink
            "
          >
            {title}
          </h1>


          {
            subtitle &&
            (
              <p
                className="
                  hidden truncate
                  text-xs
                  text-ink-muted
                  xl:block
                "
              >
                {subtitle}
              </p>
            )
          }

        </div>

      </div>


      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}

    </header>
  )
}
