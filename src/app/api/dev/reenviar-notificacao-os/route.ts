import { NextResponse } from 'next/server'

import { createAdminClient } from '@/lib/supabase/admin'
import { notificarOrdensCriadasDoChecklist } from '@/lib/email/os'


export async function POST(
  request: Request
) {

  if (
    process.env.NODE_ENV ===
    'production'
  ) {
    return NextResponse.json(
      {
        error:
          'Endpoint disponível somente em desenvolvimento.',
      },
      {
        status: 404,
      }
    )
  }


  try {

    const body =
      await request.json()

    const numero =
      Number(
        body?.numero
      )


    if (
      !Number.isInteger(numero) ||
      numero <= 0
    ) {
      return NextResponse.json(
        {
          error:
            'Número da OS inválido.',
        },
        {
          status: 400,
        }
      )
    }


    const supabase =
      createAdminClient()


    const {
      data: ordem,
      error,
    } =
      await supabase
        .from(
          'ordens_trabalho'
        )
        .select(`
          id,
          numero
        `)
        .eq(
          'numero',
          numero
        )
        .maybeSingle()


    if (error) {
      throw new Error(
        error.message
      )
    }


    if (!ordem) {
      return NextResponse.json(
        {
          error:
            `OS #${numero} não encontrada.`,
        },
        {
          status: 404,
        }
      )
    }


    const resultados =
      await notificarOrdensCriadasDoChecklist([
        {
          ordem_id:
            ordem.id,
        },
      ])


    return NextResponse.json({
      ok: true,
      os: numero,
      ordem_id:
        ordem.id,
      resultados,
    })

  } catch (erro) {

    const mensagem =
      erro instanceof Error
        ? erro.message
        : 'Erro desconhecido.'


    console.error(
      '[DEV] Reenvio de notificacao:',
      erro
    )


    return NextResponse.json(
      {
        ok: false,
        error:
          mensagem,
      },
      {
        status: 500,
      }
    )
  }
}