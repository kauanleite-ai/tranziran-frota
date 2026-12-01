import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { syncQuestarOdometer } from '@/lib/telemetria/sincronizar-questar'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Endpoint opcional para agendador (ex.: Vercel Cron), desligado sem CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const supplied = request.headers.get('authorization') ?? ''
  if (!secret || secret.length < 32) return NextResponse.json({ error: 'Agendamento desativado' }, { status: 503 })
  const correct = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(supplied)
  if (actual.length !== correct.length || !timingSafeEqual(actual, correct)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  try {
    const result = await syncQuestarOdometer(false)
    return NextResponse.json({ ok: true, totalQuestar: result.totalQuestar, gravados: result.gravados })
  } catch (error) {
    console.error('[telemetria-questar] Falha de sincronização:', error instanceof Error ? error.message : 'sem detalhes')
    return NextResponse.json({ error: 'Falha ao sincronizar Questar' }, { status: 500 })
  }
}
