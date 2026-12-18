'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { toDateKey } from '@/lib/dateKey'
import {
  cacheInjuries,
  deleteInjury as deleteRemoteInjury,
  getInjuries,
  Injury,
  InjurySeverity,
  loadCachedInjuries,
  migrateLegacyInjuries,
  syncCachedInjuries,
  upsertInjury,
} from '@/lib/injuries'

const BODY_PARTS = ['Ankle', 'Knee', 'Hip', 'Back', 'Shoulder', 'Elbow', 'Wrist', 'Neck', 'Other']

const SEVERITY_META: Record<InjurySeverity, { dot: string; border: string; bg: string; label: string }> = {
  Light:    { dot: '#4caf50', border: '#4caf50', bg: 'rgba(76,175,80,0.12)',    label: 'Light' },
  Moderate: { dot: '#ff9159', border: '#ff9159', bg: 'rgba(255,145,89,0.12)',   label: 'Moderate' },
  Severe:   { dot: '#f44336', border: '#f44336', bg: 'rgba(244,67,54,0.12)',    label: 'Severe' },
}

function todayStr() {
  return toDateKey()
}

export default function InjuryLogPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [injuries, setInjuries] = useState<Injury[]>([])
  const [addOpen,  setAddOpen]  = useState(false)
  const [syncError, setSyncError] = useState('')

  // Form state
  const [bodyPart, setBodyPart]   = useState('')
  const [severity, setSeverity]   = useState<InjurySeverity>('Light')
  const [restDays, setRestDays]   = useState(7)
  const [date,     setDate]       = useState(todayStr())
  const [notes,    setNotes]      = useState('')

  useEffect(() => {
    if (!user) {
      setInjuries(loadCachedInjuries())
      return
    }

    let cancelled = false
    const cached = loadCachedInjuries(user.uid)
    if (cached.length > 0) setInjuries(cached)

    async function load() {
      try {
        const userId = user!.uid
        await migrateLegacyInjuries(userId)
        await syncCachedInjuries(userId)
        const remote = await getInjuries(userId)
        if (!cancelled) {
          setInjuries(remote)
          setSyncError('')
        }
      } catch {
        if (!cancelled) setSyncError('Showing local injury data. Sync will retry next time.')
      }
    }

    load()
    return () => { cancelled = true }
  }, [user])

  function persistLocal(list: Injury[]) {
    setInjuries(list)
    if (user) cacheInjuries(user.uid, list)
  }

  function openAdd() {
    setBodyPart(''); setSeverity('Light'); setRestDays(7); setDate(todayStr()); setNotes('')
    setAddOpen(true)
  }

  function handleSave() {
    if (!bodyPart || !user) return
    const injury: Injury = { id: Date.now().toString(), bodyPart, severity, restDays, date, notes, resolved: false }
    const list = [
      injury,
      ...injuries,
    ]
    persistLocal(list); setAddOpen(false)
    upsertInjury(user.uid, injury)
      .then(() => setSyncError(''))
      .catch(() => setSyncError('Saved locally. Sync will retry next time.'))
  }

  function toggleResolved(id: string) {
    if (!user) return
    let updated: Injury | undefined
    const list = injuries.map(i =>
      i.id === id
        ? (updated = { ...i, resolved: !i.resolved, resolvedDate: !i.resolved ? todayStr() : undefined })
        : i
    )
    persistLocal(list)
    if (updated) {
      upsertInjury(user.uid, updated)
        .then(() => setSyncError(''))
        .catch(() => setSyncError('Saved locally. Sync will retry next time.'))
    }
  }

  function deleteInjury(id: string) {
    if (!user) return
    const list = injuries.filter(i => i.id !== id)
    persistLocal(list)
    deleteRemoteInjury(user.uid, id)
      .then(() => setSyncError(''))
      .catch(() => setSyncError('Deleted locally, but remote delete failed. It may reappear after refresh.'))
  }

  const active   = injuries.filter(i => !i.resolved)
  const resolved = injuries.filter(i => i.resolved)

  return (
    <div className="max-w-lg mx-auto px-4 pt-6 pb-10" style={{ background: '#121212', minHeight: '100vh' }}>

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <button className="hd-tap" onClick={() => router.back()} aria-label="Back" style={{ color: '#888' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <h1 className="text-xl font-black text-white">Injury Log</h1>
        </div>
        <button onClick={openAdd} aria-label="Log injury" className="hd-tap p-2" style={{ color: '#888' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
      </div>

      {syncError && (
        <div className="rounded-2xl px-4 py-3 mb-4 text-sm font-semibold"
          style={{ background: 'rgba(255,145,89,0.1)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.25)' }}>
          {syncError}
        </div>
      )}

      {/* Empty state */}
      {injuries.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <MedicalIcon />
          <p className="text-lg font-bold" style={{ color: 'var(--hd-subtle)' }}>No injuries logged</p>
          <p className="text-sm" style={{ color: 'var(--hd-subtle)' }}>Tap + to record an injury</p>
        </div>
      )}

      {/* Active injuries */}
      {active.length > 0 && (
        <div className="mb-5">
          <p className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: '#f44336' }}>
            ACTIVE ({active.length})
          </p>
          <div className="space-y-2">
            {active.map(inj => {
              const meta = SEVERITY_META[inj.severity]
              return (
                <div key={inj.id} className="rounded-2xl px-4 py-4 flex items-start gap-3"
                  style={{ background: '#1a1a1a', border: `1px solid ${meta.dot}33` }}>
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1" style={{ background: meta.dot }} />
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-white text-sm">{inj.bodyPart}</p>
                    <p className="text-sm font-semibold mt-0.5" style={{ color: meta.dot }}>{inj.severity}</p>
                    {inj.restDays > 0 && <p className="text-sm mt-0.5" style={{ color: 'var(--hd-subtle)' }}>{inj.restDays} rest day{inj.restDays !== 1 ? 's' : ''}</p>}
                    {inj.notes && <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--hd-subtle)' }}>{inj.notes}</p>}
                    <p className="text-sm mt-1" style={{ color: 'var(--hd-subtle)' }}>{inj.date}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    <button onClick={() => toggleResolved(inj.id)}
                      className="text-sm px-3 h-11 rounded-lg font-bold"
                      style={{ background: 'rgba(76,175,80,0.1)', color: '#4caf50', border: '1px solid rgba(76,175,80,0.3)' }}>
                      Mark resolved
                    </button>
                    <button onClick={() => deleteInjury(inj.id)} aria-label={`Delete ${inj.bodyPart} injury`} className="w-11 h-11 flex items-center justify-center" style={{ color: 'var(--hd-subtle)' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Resolved injuries */}
      {resolved.length > 0 && (
        <div>
          <p className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: 'var(--hd-subtle)' }}>
            RESOLVED ({resolved.length})
          </p>
          <div className="space-y-2">
            {resolved.map(inj => (
              <div key={inj.id} className="rounded-2xl px-4 py-3 flex items-center gap-3"
                style={{ background: '#111', border: '1px solid #1e1e1e' }}>
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: '#4caf50' }} />
                <div className="flex-1">
                  <p className="font-bold text-sm" style={{ color: 'var(--hd-subtle)', textDecoration: 'line-through' }}>{inj.bodyPart}</p>
                  <p className="text-sm" style={{ color: 'var(--hd-subtle)' }}>{inj.severity} · {inj.date}</p>
                </div>
                <button onClick={() => toggleResolved(inj.id)} className="text-sm h-11 px-2" style={{ color: 'var(--hd-subtle)' }}>Reopen</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Log Injury bottom sheet ── */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.88)' }}
          onClick={() => setAddOpen(false)}>
          <div className="no-scrollbar w-full max-w-lg rounded-t-3xl pb-10 overflow-y-auto"
            style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', maxHeight: '90vh' }}
            onClick={e => e.stopPropagation()}>

            {/* Sheet handle + header */}
            <div className="px-6 pt-4 pb-4 sticky top-0 z-10" style={{ background: '#1a1a1a' }}>
              <div className="w-10 h-1 rounded-full mx-auto mb-4" style={{ background: '#333' }} />
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-white">Log Injury</h2>
                <button onClick={() => setAddOpen(false)} aria-label="Close" className="hd-tap" style={{ color: 'var(--hd-subtle)' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            </div>

            <div className="px-6 space-y-5 pb-2">
              {/* Body Part */}
              <div>
                <p className="text-sm font-semibold mb-3" style={{ color: 'var(--hd-subtle)' }}>Body Part</p>
                <div className="flex flex-wrap gap-2">
                  {BODY_PARTS.map(bp => {
                    const sel = bodyPart === bp
                    return (
                      <button key={bp} onClick={() => setBodyPart(bp)}
                        className="px-4 h-11 rounded-full text-sm font-semibold transition-colors"
                        style={{
                          border: `1.5px solid ${sel ? '#f44336' : '#2a2a2a'}`,
                          color: sel ? '#f44336' : '#888',
                          background: sel ? 'rgba(244,67,54,0.08)' : '#222',
                        }}>
                        {bp}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Severity */}
              <div>
                <p className="text-sm font-semibold mb-3" style={{ color: 'var(--hd-subtle)' }}>Severity</p>
                <div className="flex gap-2">
                  {(['Light', 'Moderate', 'Severe'] as InjurySeverity[]).map(s => {
                    const meta = SEVERITY_META[s]
                    const sel = severity === s
                    return (
                      <button key={s} onClick={() => setSeverity(s)}
                        className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold text-sm transition-colors"
                        style={{
                          border: `1.5px solid ${sel ? meta.border : '#2a2a2a'}`,
                          background: sel ? meta.bg : '#222',
                          color: sel ? '#fff' : 'var(--hd-subtle)',
                        }}>
                        <div className="w-2.5 h-2.5 rounded-full" style={{ background: meta.dot }} />
                        {s}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Rest Days */}
              <div>
                <p className="text-sm font-semibold mb-3" style={{ color: 'var(--hd-subtle)' }}>Rest Days</p>
                <div className="flex items-center gap-4">
                  <button onClick={() => setRestDays(d => Math.max(0, d - 1))} aria-label="Fewer rest days"
                    className="hd-tap w-10 h-10 rounded-full flex items-center justify-center text-xl font-black"
                    style={{ background: '#222', color: '#888', border: '1px solid #333' }}>
                    −
                  </button>
                  <span className="text-3xl font-black text-white w-10 text-center">{restDays}</span>
                  <button onClick={() => setRestDays(d => d + 1)} aria-label="More rest days"
                    className="hd-tap w-10 h-10 rounded-full flex items-center justify-center text-xl font-black"
                    style={{ background: '#222', color: '#888', border: '1px solid #333' }}>
                    +
                  </button>
                </div>
              </div>

              {/* Date */}
              <div>
                <p className="text-sm font-semibold mb-2" style={{ color: 'var(--hd-subtle)' }}>Date (YYYY-MM-DD)</p>
                <input
                  type="text"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  placeholder="2026-04-27"
                  className="w-full px-4 py-3.5 rounded-2xl text-white font-semibold focus:outline-none"
                  style={{ background: '#111', border: '1px solid #2a2a2a' }}
                />
              </div>

              {/* Notes */}
              <div>
                <p className="text-sm font-semibold mb-2" style={{ color: 'var(--hd-subtle)' }}>Notes (optional)</p>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="How did it happen?"
                  rows={3}
                  className="w-full px-4 py-3.5 rounded-2xl text-white focus:outline-none resize-none text-sm"
                  style={{ background: '#111', border: '1px solid #2a2a2a', color: '#ccc' }}
                />
              </div>

              {/* Save */}
              <button onClick={handleSave} disabled={!bodyPart}
                className="w-full py-4 rounded-2xl font-black text-white text-lg transition-opacity"
                style={{ background: 'linear-gradient(135deg,#f44336,#f87171)', opacity: bodyPart ? 1 : 0.4 }}>
                Save Injury
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MedicalIcon() {
  return (
    <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="1.5" strokeLinecap="round">
      <line x1="12" y1="2" x2="12" y2="22"/>
      <line x1="2" y1="12" x2="22" y2="12"/>
      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
      <line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/>
    </svg>
  )
}
