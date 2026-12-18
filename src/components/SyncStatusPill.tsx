'use client'

export type SyncStatus = 'offline' | 'pending' | 'syncing' | 'synced'

const STATUS_META: Record<SyncStatus, { label: string; color: string; bg: string; border: string }> = {
  offline: {
    label: 'Offline saved',
    color: '#7dd3fc',
    bg: 'rgba(12,179,255,0.1)',
    border: 'rgba(12,179,255,0.24)',
  },
  pending: {
    label: 'Waiting to sync',
    color: '#fbbf24',
    bg: 'rgba(251,191,36,0.1)',
    border: 'rgba(251,191,36,0.24)',
  },
  syncing: {
    label: 'Syncing',
    color: '#ff9159',
    bg: 'rgba(255,145,89,0.1)',
    border: 'rgba(255,145,89,0.24)',
  },
  synced: {
    label: 'Synced',
    color: '#4caf50',
    bg: 'rgba(76,175,80,0.12)',
    border: 'rgba(76,175,80,0.26)',
  },
}

export default function SyncStatusPill({ status, label, compact = false }: { status: SyncStatus; label?: string; compact?: boolean }) {
  const meta = STATUS_META[status]
  const isSpinning = status === 'syncing'

  return (
    <span
      className={`inline-flex items-center rounded-full text-xs whitespace-nowrap ${compact ? 'gap-1.5 font-semibold' : 'gap-2 px-3 py-1.5 font-black'}`}
      style={compact ? { color: meta.color } : { color: meta.color, background: meta.bg, border: `1px solid ${meta.border}` }}
    >
      <span
        className={`w-2 h-2 rounded-full ${isSpinning ? 'animate-pulse' : ''}`}
        style={{ background: meta.color, boxShadow: `0 0 10px ${meta.color}` }}
      />
      {label ?? meta.label}
    </span>
  )
}
