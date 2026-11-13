import { NextRequest, NextResponse } from 'next/server'
import {
  ADMIN_OVERVIEW_METRICS,
  AdminOverviewCounts,
  buildAdminOverviewCards,
  getAdminOverviewSince,
} from '@/lib/adminOverview'
import { verifyAdminRequest } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

const RECENT_DAYS = 7

export async function GET(req: NextRequest) {
  if (!await verifyAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const now = new Date()
    const entries = await Promise.all(
      ADMIN_OVERVIEW_METRICS.map(async metric => {
        const since = getAdminOverviewSince(now, RECENT_DAYS, metric.dateType)
        const [{ count: total, error: totalError }, { count: recent, error: recentError }] = await Promise.all([
          supabaseAdmin.from(metric.table).select('*', { count: 'exact', head: true }),
          supabaseAdmin
            .from(metric.table)
            .select('*', { count: 'exact', head: true })
            .gte(metric.dateColumn, since),
        ])

        if (totalError) throw totalError
        if (recentError) throw recentError

        return [metric.key, { total: total ?? 0, recent: recent ?? 0 }] as const
      })
    )

    const counts = Object.fromEntries(entries) as AdminOverviewCounts

    return NextResponse.json({
      recentDays: RECENT_DAYS,
      generatedAt: now.toISOString(),
      cards: buildAdminOverviewCards(counts),
    })
  } catch {
    return NextResponse.json({ error: 'Failed to load admin overview' }, { status: 500 })
  }
}
