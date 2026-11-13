'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth, useUserTier } from '@/contexts/AuthContext'
import { getSessionToken } from '@/lib/supabase'
import { BasketballIcon } from '@/components/AppIcons'

interface UserResult {
  uid: string
  email: string
  inviteCode: string
  tier: number
  expiresAt: string | null
  displayName: string | null
  avatar: string | null
}

interface AdminOverviewCard {
  key: string
  label: string
  total: number
  recent: number
}

const TIER_LABELS: Record<number, string> = {
  1: 'T1 — Standard',
  2: 'T2 — Legacy Stripe',
  9: 'T9 — Legacy Grant',
  21: 'T21 — Admin',
}

function isExpiringSoon(iso: string | null): boolean {
  if (!iso) return false
  return new Date(iso).getTime() < Date.now() + 14 * 86400000
}

function isExpired(iso: string | null): boolean {
  if (!iso) return false
  return new Date(iso).getTime() < Date.now()
}

export default function AdminPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { tierInfo, tierLoading } = useUserTier()

  // ── Search ────────────────────────────────────────────────────────────────
  const [query, setQuery]           = useState('')
  const [searching, setSearching]   = useState(false)
  const [result, setResult]         = useState<UserResult | null>(null)
  const [searchError, setSearchError] = useState('')
  const [newTier, setNewTier]       = useState<number>(1)
  const [newExpiry, setNewExpiry]   = useState('')
  const [saving, setSaving]         = useState(false)
  const [saveMsg, setSaveMsg]       = useState('')

  // ── Operations overview ──────────────────────────────────────────────────
  const [overviewCards, setOverviewCards] = useState<AdminOverviewCard[]>([])
  const [overviewDays, setOverviewDays] = useState(7)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [overviewError, setOverviewError] = useState('')

  // ── T9 list ───────────────────────────────────────────────────────────────
  const [t9List, setT9List]           = useState<UserResult[]>([])
  const [t9Loading, setT9Loading]     = useState(false)
  const [expandedUid, setExpandedUid] = useState<string | null>(null)
  const [editTier, setEditTier]       = useState<number>(9)
  const [editExpiry, setEditExpiry]   = useState('')
  const [editSaving, setEditSaving]   = useState(false)
  const [editMsg, setEditMsg]         = useState('')

  const loadOverview = useCallback(async () => {
    if (!user) return
    setOverviewLoading(true)
    setOverviewError('')
    try {
      const token = await getSessionToken()
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok) {
        setOverviewError(data.error ?? 'Failed to load overview')
        return
      }
      setOverviewCards(data.cards ?? [])
      setOverviewDays(data.recentDays ?? 7)
    } catch {
      setOverviewError('Failed to load overview')
    } finally {
      setOverviewLoading(false)
    }
  }, [user])

  const loadT9List = useCallback(async () => {
    if (!user) return
    setT9Loading(true)
    try {
      const token = await getSessionToken()
      const res = await fetch('/api/admin/user-tier?list=t9', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) setT9List(await res.json())
    } finally {
      setT9Loading(false)
    }
  }, [user])

  useEffect(() => {
    if (tierLoading || !tierInfo.isAdmin || !user) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        void loadOverview()
        void loadT9List()
      }
    })
    return () => { cancelled = true }
  }, [tierLoading, tierInfo.isAdmin, user, loadOverview, loadT9List])

  // ── Guards ────────────────────────────────────────────────────────────────
  if (tierLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin"
          style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    )
  }
  if (!tierInfo.isAdmin) { router.replace('/dashboard'); return null }

  // ── Handlers ──────────────────────────────────────────────────────────────
  async function handleSearch() {
    if (!query.trim() || !user) return
    setSearching(true); setSearchError(''); setResult(null); setSaveMsg('')
    try {
      const token = await getSessionToken()
      const res = await fetch(`/api/admin/user-tier?q=${encodeURIComponent(query.trim())}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok) { setSearchError(data.error ?? 'User not found'); return }
      setResult(data); setNewTier(data.tier)
      setNewExpiry(data.expiresAt ? data.expiresAt.slice(0, 10) : '')
    } catch {
      setSearchError('Search failed')
    } finally {
      setSearching(false)
    }
  }

  async function handleSave() {
    if (!result || !user) return
    setSaving(true); setSaveMsg('')
    try {
      const token = await getSessionToken()
      const expiresAt = newTier === 9 && newExpiry ? new Date(newExpiry).toISOString() : null
      const res = await fetch('/api/admin/user-tier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ uid: result.uid, tier: newTier, expiresAt }),
      })
      const data = await res.json()
      if (!res.ok) { setSaveMsg(`Error: ${data.error}`); return }
      setSaveMsg('Tier updated!')
      setResult({ ...result, tier: newTier, expiresAt })
      // Refresh T9 list if the change affects T9
      if (result.tier === 9 || newTier === 9) loadT9List()
    } catch {
      setSaveMsg('Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function handleListSave(uid: string) {
    if (!user) return
    setEditSaving(true); setEditMsg('')
    try {
      const token = await getSessionToken()
      const expiresAt = editTier === 9 && editExpiry ? new Date(editExpiry).toISOString() : null
      const res = await fetch('/api/admin/user-tier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ uid, tier: editTier, expiresAt }),
      })
      const data = await res.json()
      if (!res.ok) { setEditMsg(`Error: ${data.error}`); return }
      setEditMsg('Updated!')
      if (editTier === 9) {
        setT9List(prev => prev.map(u => u.uid === uid ? { ...u, expiresAt } : u))
      } else {
        setT9List(prev => prev.filter(u => u.uid !== uid))
        setExpandedUid(null)
      }
    } catch {
      setEditMsg('Save failed')
    } finally {
      setEditSaving(false)
    }
  }

  function expandRow(u: UserResult) {
    setExpandedUid(u.uid)
    setEditTier(u.tier)
    setEditExpiry(u.expiresAt ? u.expiresAt.slice(0, 10) : '')
    setEditMsg('')
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen" style={{ background: '#0d0d0d', paddingBottom: 80 }}>
      <div className="max-w-2xl mx-auto">

        {/* Header */}
        <div className="sticky top-0 z-20 px-4 pt-12 pb-3" style={{ background: '#0d0d0d' }}>
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()}
              className="w-8 h-8 flex items-center justify-center rounded-full"
              style={{ background: 'rgba(255,255,255,0.06)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
                <path d="M19 12H5M12 5l-7 7 7 7"/>
              </svg>
            </button>
            <div>
              <h1 className="font-black text-white" style={{ fontSize: 20 }}>Admin Panel</h1>
              <p style={{ fontSize: 11, color: '#ff9159' }}>T21 ADMIN ACCESS</p>
            </div>
          </div>
        </div>

        <div className="px-4 mt-2 space-y-4">

          {/* ── Operations overview ── */}
          <div className="p-4 rounded-2xl" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="font-black text-white" style={{ fontSize: 14 }}>Operations Overview</p>
                <p style={{ fontSize: 11, color: '#666', marginTop: 2 }}>Core HoopDiary activity, last {overviewDays} days</p>
              </div>
              <button onClick={loadOverview} disabled={overviewLoading}
                className="px-3 py-1.5 rounded-lg font-black transition-opacity"
                style={{ fontSize: 11, background: 'rgba(255,255,255,0.06)', color: '#777', opacity: overviewLoading ? 0.5 : 1 }}>
                {overviewLoading ? '…' : 'Refresh'}
              </button>
            </div>

            {overviewError ? (
              <p className="font-semibold" style={{ fontSize: 12, color: '#ff7351' }}>{overviewError}</p>
            ) : overviewLoading && overviewCards.length === 0 ? (
              <div className="flex justify-center py-6">
                <div className="w-5 h-5 border-2 rounded-full animate-spin"
                  style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {overviewCards.map(card => (
                  <div key={card.key} className="p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <p className="font-black text-white" style={{ fontSize: 22, lineHeight: 1 }}>{card.total.toLocaleString()}</p>
                    <p className="font-black mt-2" style={{ fontSize: 11, color: '#aaa' }}>{card.label}</p>
                    <p className="font-semibold mt-1" style={{ fontSize: 10, color: card.recent > 0 ? '#ff9159' : '#555' }}>
                      +{card.recent.toLocaleString()} in {overviewDays}d
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="font-black text-white px-1" style={{ fontSize: 14 }}>Legacy Access Tools</p>
            <p className="px-1 mt-1" style={{ fontSize: 11, color: '#666' }}>For admin access and historical tier records only.</p>
          </div>

          {/* ── Search ── */}
          <div className="p-4 rounded-2xl" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
            <p className="font-black text-white mb-3" style={{ fontSize: 13 }}>Find User</p>
            <div className="flex gap-2">
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="Invite code (e.g. HD-ABC123)"
                className="flex-1 px-3 py-2.5 rounded-xl text-white font-semibold focus:outline-none"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 13 }}
              />
              <button onClick={handleSearch} disabled={searching}
                className="px-4 py-2.5 rounded-xl font-black transition-opacity"
                style={{ background: '#ff9159', color: '#000', fontSize: 13, opacity: searching ? 0.6 : 1 }}>
                {searching ? '…' : 'Search'}
              </button>
            </div>
            {searchError && (
              <p className="mt-2 font-semibold" style={{ fontSize: 12, color: '#ff7351' }}>{searchError}</p>
            )}
          </div>

          {/* ── Search result ── */}
          {result && (
            <div className="p-4 rounded-2xl space-y-4"
              style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div>
                <p className="font-black text-white mb-3" style={{ fontSize: 13 }}>User Info</p>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                    {result.avatar
                      ? <img src={result.avatar} alt="" className="w-full h-full object-cover"
                          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                      : null}
                    <BasketballIcon size={24} color="#ff9159" strokeWidth={2} />
                  </div>
                  <div>
                    <p className="font-black text-white" style={{ fontSize: 15 }}>{result.displayName || '(no display name)'}</p>
                    <p style={{ fontSize: 11, color: '#555' }}>{result.email}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  {([
                    ['Invite Code', result.inviteCode],
                    ['Current Tier', TIER_LABELS[result.tier] ?? String(result.tier)],
                    ...(result.expiresAt ? [['Expires', result.expiresAt.slice(0, 10)] as [string, string]] : []),
                  ] as [string, string][]).map(([label, value]) => (
                    <div key={label} className="flex gap-3">
                      <span className="flex-shrink-0 font-black" style={{ fontSize: 11, color: '#555', width: 80 }}>{label}</span>
                      <span style={{ fontSize: 11, color: '#aaa', wordBreak: 'break-all' }}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: 16 }}>
                <p className="font-black text-white mb-3" style={{ fontSize: 13 }}>Update Tier</p>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  {[1, 2, 9].map(t => (
                    <button key={t} onClick={() => { setNewTier(t); setSaveMsg('') }}
                      className="py-2.5 px-3 rounded-xl font-black text-left transition-all"
                      style={{ fontSize: 12, background: newTier === t ? 'rgba(255,145,89,0.15)' : 'rgba(255,255,255,0.04)', border: `1px solid ${newTier === t ? 'rgba(255,145,89,0.4)' : 'rgba(255,255,255,0.06)'}`, color: newTier === t ? '#ff9159' : '#555' }}>
                      {TIER_LABELS[t]}
                    </button>
                  ))}
                </div>
                {newTier === 9 && (
                  <div className="mb-3">
                    <p className="font-black mb-2" style={{ fontSize: 11, color: '#555' }}>Expiry Date</p>
                    <input type="date" value={newExpiry} onChange={e => setNewExpiry(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl font-semibold text-white focus:outline-none"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 13, colorScheme: 'dark' }} />
                    <p style={{ fontSize: 11, color: '#444', marginTop: 4 }}>Leave empty = no expiry</p>
                  </div>
                )}
                <button onClick={handleSave} disabled={saving}
                  className="w-full py-3 rounded-xl font-black transition-opacity"
                  style={{ background: '#ff9159', color: '#000', fontSize: 13, opacity: saving ? 0.6 : 1 }}>
                  {saving ? 'Saving…' : `Set ${TIER_LABELS[newTier]}`}
                </button>
                {saveMsg && (
                  <p className="text-center font-semibold mt-2"
                    style={{ fontSize: 12, color: saveMsg.startsWith('Error') ? '#ff7351' : '#4ade80' }}>
                    {saveMsg}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ── T9 Users List ── */}
          <div className="p-4 rounded-2xl" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="font-black text-white" style={{ fontSize: 13 }}>Legacy Grant Users</p>
                {!t9Loading && (
                  <p style={{ fontSize: 11, color: '#555', marginTop: 1 }}>{t9List.length} user{t9List.length !== 1 ? 's' : ''}</p>
                )}
              </div>
              <button onClick={loadT9List} disabled={t9Loading}
                className="px-3 py-1.5 rounded-lg font-black transition-opacity"
                style={{ fontSize: 11, background: 'rgba(255,255,255,0.06)', color: '#555', opacity: t9Loading ? 0.5 : 1 }}>
                {t9Loading ? '…' : 'Refresh'}
              </button>
            </div>

            {t9Loading ? (
              <div className="flex justify-center py-6">
                <div className="w-5 h-5 border-2 rounded-full animate-spin"
                  style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
              </div>
            ) : t9List.length === 0 ? (
              <p className="text-center py-4" style={{ fontSize: 12, color: '#444' }}>No legacy grant users</p>
            ) : (
              <div className="space-y-2">
                {t9List.map(u => {
                  const expanded  = expandedUid === u.uid
                  const expired   = isExpired(u.expiresAt)
                  const soonish   = isExpiringSoon(u.expiresAt)
                  const expiryColor = expired ? '#ff5252' : soonish ? '#ff9159' : u.expiresAt ? '#888' : '#4ade80'

                  return (
                    <div key={u.uid} style={{ borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: `1px solid ${expanded ? 'rgba(255,145,89,0.2)' : 'rgba(255,255,255,0.05)'}` }}>

                      {/* Row */}
                      <button className="w-full flex items-center gap-3 p-3 text-left"
                        onClick={() => expanded ? setExpandedUid(null) : expandRow(u)}>
                        <div className="w-9 h-9 rounded-xl flex-shrink-0 overflow-hidden flex items-center justify-center"
                          style={{ background: 'rgba(255,255,255,0.06)' }}>
                          {u.avatar
                            ? <img src={u.avatar} alt="" className="w-full h-full object-cover" />
                            : <BasketballIcon size={18} color="#ff9159" strokeWidth={2} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-white truncate" style={{ fontSize: 13 }}>
                            {u.displayName || '(no name)'}
                          </p>
                          <p className="truncate" style={{ fontSize: 11, color: '#555' }}>{u.email}</p>
                        </div>
                        <div className="flex-shrink-0 text-right">
                          <p className="font-black" style={{ fontSize: 12, color: expiryColor }}>
                            {u.expiresAt ? u.expiresAt.slice(0, 10) : '∞'}
                          </p>
                          {expired && <p style={{ fontSize: 10, color: '#ff5252' }}>EXPIRED</p>}
                        </div>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="2.5" strokeLinecap="round"
                          style={{ flexShrink: 0, transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}>
                          <polyline points="9 18 15 12 9 6"/>
                        </svg>
                      </button>

                      {/* Inline edit */}
                      {expanded && (
                        <div style={{ padding: '0 12px 12px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                          <p style={{ fontSize: 10, color: '#444', margin: '10px 0 8px', fontWeight: 700, letterSpacing: 1 }}>
                            {u.inviteCode || u.uid}
                          </p>

                          {/* Tier buttons */}
                          <div className="grid grid-cols-3 gap-1.5 mb-3">
                            {[1, 2, 9].map(t => (
                              <button key={t} onClick={() => setEditTier(t)}
                                className="py-2 rounded-lg font-black transition-all"
                                style={{ fontSize: 11, background: editTier === t ? 'rgba(255,145,89,0.15)' : 'rgba(255,255,255,0.04)', border: `1px solid ${editTier === t ? 'rgba(255,145,89,0.4)' : 'rgba(255,255,255,0.06)'}`, color: editTier === t ? '#ff9159' : '#555' }}>
                                {TIER_LABELS[t].split(' — ')[0]}
                              </button>
                            ))}
                          </div>

                          {/* Expiry date — only for T9 */}
                          {editTier === 9 && (
                            <div className="mb-3">
                              <input type="date" value={editExpiry} onChange={e => setEditExpiry(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl text-white focus:outline-none"
                                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 13, colorScheme: 'dark' }} />
                              <p style={{ fontSize: 10, color: '#333', marginTop: 3 }}>Empty = no expiry (permanent)</p>
                            </div>
                          )}

                          <button onClick={() => handleListSave(u.uid)} disabled={editSaving}
                            className="w-full py-2.5 rounded-xl font-black transition-opacity"
                            style={{ background: '#ff9159', color: '#000', fontSize: 12, opacity: editSaving ? 0.6 : 1 }}>
                            {editSaving ? 'Saving…' : `Set ${TIER_LABELS[editTier]?.split(' — ')[0] ?? editTier}`}
                          </button>

                          {editMsg && (
                            <p className="text-center mt-1.5 font-semibold"
                              style={{ fontSize: 11, color: editMsg.startsWith('Error') ? '#ff7351' : '#4ade80' }}>
                              {editMsg}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  )
}
