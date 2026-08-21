'use client'

import {
  Car,
  ClipboardList,
  ShieldAlert,
  Truck,
} from 'lucide-react'


type NaturezaChecklist =
  | 'inicial'
  | 'periodico'
  | 'operacional'


interface Props {

  perfilCodigo:
    string

  perfilNome:
    string

  layoutMobile:
    string

  natureza:
    NaturezaChecklist

  contextoNome:
    string

  totalPendencias:
    number
}


/*
 * P5.6-C - EXPERIENCIA POR PERFIL
 *
 * O template decide O QUE sera inspecionado.
 *
 * Este componente decide COMO apresentar o inicio da
 * inspecao de acordo com o perfil operacional.
 *
 * Nao duplica o motor do checklist.
 */
export function MobileChecklistProfileIntro({

  perfilCodigo,
  perfilNome,
  layoutMobile,
  natureza,
  contextoNome,
  totalPendencias,

}: Props) {


  const configuracao =
    layoutMobile ===
      'cavalo'
      ? {

          titulo:
            'Cavalo mecânico',

          descricao:
            'Inspeção do cavalo com foco nos itens mecânicos, segurança e condições operacionais.',

          etiqueta:
            'CAVALO',

          Icon:
            Truck,
        }

      : layoutMobile ===
          'carreta'
        ? {

            titulo:
              'Carreta P4',

            descricao:
              'Inspeção direcionada à condição da carreta e ao fluxo operacional de entrada e saída do P4.',

            etiqueta:
              'CARRETA P4',

            Icon:
              Truck,
          }

        : layoutMobile ===
            'veiculo_leve'
          ? {

              titulo:
                'Veículo leve',

              descricao:
                'Inspeção objetiva dos itens de segurança, conservação e operação do veículo leve.',

              etiqueta:
                'GOL',

              Icon:
                Car,
            }

          : layoutMobile ===
              'utilitario'
            ? {

                titulo:
                  'Utilitário',

                descricao:
                  'Inspeção do utilitário com foco em segurança, conservação e condições de trabalho.',

                etiqueta:
                  'FIORINO',

                Icon:
                  Car,
              }

            : {

                titulo:
                  perfilNome,

                descricao:
                  'Inspeção configurada de acordo com o perfil operacional deste veículo.',

                etiqueta:
                  perfilCodigo
                    .replaceAll(
                      '_',
                      ' '
                    )
                    .toUpperCase(),

                Icon:
                  ClipboardList,
              }


  const naturezaLabel =
    natureza ===
      'inicial'
      ? 'Inicial'

      : natureza ===
          'periodico'
        ? 'Periódica'

        : 'Operacional'


  const Icon =
    configuracao.Icon


  return (

    <section
      data-checklist-layout={
        layoutMobile
      }
      className="
        overflow-hidden
        rounded-[9px]
        border border-line
        bg-white
      "
    >

      <div
        className="
          flex
          items-start
          gap-3
          px-4 py-4
        "
      >

        <div
          className="
            grid h-11 w-11
            shrink-0
            place-items-center
            rounded-[8px]
            bg-navy-50
            text-navy-700
          "
        >

          <Icon
            className="h-5 w-5"
            strokeWidth={1.75}
          />

        </div>


        <div
          className="
            min-w-0
            flex-1
          "
        >

          <div
            className="
              flex
              flex-wrap
              items-center
              gap-1.5
            "
          >

            <span
              className="
                rounded-full
                bg-navy-50
                px-2 py-1
                text-[9px]
                font-bold
                tracking-[0.08em]
                text-navy-700
              "
            >
              {
                configuracao
                  .etiqueta
              }
            </span>


            <span
              className="
                rounded-full
                bg-surface-muted
                px-2 py-1
                text-[9px]
                font-semibold
                text-ink-muted
              "
            >
              {naturezaLabel}
            </span>


            <span
              className="
                rounded-full
                bg-surface-muted
                px-2 py-1
                text-[9px]
                font-semibold
                text-ink-muted
              "
            >
              {contextoNome}
            </span>

          </div>


          <h2
            className="
              mt-2
              text-base
              font-semibold
              text-ink
            "
          >
            {
              configuracao
                .titulo
            }
          </h2>


          <p
            className="
              mt-1
              text-xs
              leading-relaxed
              text-ink-muted
            "
          >
            {
              configuracao
                .descricao
            }
          </p>

        </div>

      </div>


      {
        totalPendencias >
          0 &&
        (
          <div
            className="
              flex
              items-start
              gap-2
              border-t
              border-state-warn/20
              bg-state-warn-bg
              px-4 py-3
            "
          >

            <ShieldAlert
              className="
                mt-0.5
                h-4 w-4
                shrink-0
                text-state-warn
              "
              strokeWidth={1.75}
            />


            <div>

              <p
                className="
                  text-xs
                  font-semibold
                  text-ink
                "
              >
                {
                  totalPendencias
                } pendência(s) em tratamento
              </p>


              <p
                className="
                  mt-0.5
                  text-[11px]
                  leading-relaxed
                  text-ink-muted
                "
              >
                Elas serão exibidas nos respectivos itens.
                A inspeção atual continua normalmente.
              </p>

            </div>

          </div>
        )
      }

    </section>
  )
}