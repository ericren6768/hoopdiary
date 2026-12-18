'use client'

import { useState, useEffect, useRef, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import {
  getGames, getActiveSeason, setActiveSeason,
  getSeasonsList, saveSeasonsList,
  loadSeasonData, getSeasonMeta, saveSeasonMeta, SeasonMeta,
  deleteGame, upsertGame,
} from '@/lib/games'
import { GameRecord, getGameSummary } from '@/types/game'
import { getSupabase } from '@/lib/supabase'
import { AlertIcon } from '@/components/AppIcons'

const ACCENT     = '#ff9159'
const CROP_SIZE  = 280
const OUT_SIZE   = 400

const ICON_KEYS = [
  'basketball', 'trophy', 'award', 'star', 'basketball-x', 'medal',
  'flag', 'diamond', 'shield-check', 'flame', 'zap', 'hoop', 'whistle', 'jersey',
]

const EMPTY_FORM = { name: '', teamName: '', jerseyNumber: '', startDate: '', endDate: '', icon: 'trophy' }
type Form = typeof EMPTY_FORM

function logoPath(uid: string, seasonName: string) {
  return `${uid}/${seasonName.replace(/\s+/g, '-')}/logo.jpg`
}

function SeasonEditInner() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const editingKeyParam = searchParams?.get('key')
  const editingKey = editingKeyParam ? decodeURIComponent(editingKeyParam) : null

  const [seasons,   setSeasons]   = useState<string[]>([])
  const [active,    setActive]    = useState('')
  const [games,     setGames]     = useState<GameRecord[]>([])
  const [meta,      setMeta]      = useState<Record<string, SeasonMeta>>({})
  const [fetching,  setFetching]  = useState(true)
  const [saving,    setSaving]    = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [form,         setForm]         = useState<Form>(EMPTY_FORM)
  const [hideOpponents, setHideOpponents] = useState(false)

  const [showDeleteConfirm,  setShowDeleteConfirm]  = useState(false)
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('')

  const logoInputRef                               = useRef<HTMLInputElement>(null)
  const [logoCropSrc,     setLogoCropSrc]          = useState<string | null>(null)
  const [logoPreview,     setLogoPreview]          = useState<string | null>(null)
  const [pendingLogoBlob, setPendingLogoBlob]      = useState<Blob | null>(null)
  const [removeLogoFlag,  setRemoveLogoFlag]       = useState(false)

  useEffect(() => { if (!loading && !user) router.replace('/login') }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    Promise.all([loadSeasonData(user.uid), getGames(user.uid)]).then(([, all]) => {
      setGames(all)
      setActive(getActiveSeason())
      const m = getSeasonMeta()
      setMeta(m)
      setSeasons(getSeasonsList())
      if (editingKey) {
        const sm = m[editingKey] ?? { name: editingKey, icon: 'trophy' }
        setForm({
          name:         sm.name,
          teamName:     sm.teamName     ?? '',
          jerseyNumber: sm.jerseyNumber ?? '',
          startDate:    sm.startDate    ?? '',
          endDate:      sm.endDate      ?? '',
          icon:         sm.icon         ?? 'trophy',
        })
        setHideOpponents(sm.hideOpponents ?? false)
        setLogoPreview(sm.logoUrl ?? null)
      }
      setFetching(false)
    })
  }, [user, editingKey])

  function setF(key: keyof Form, val: string) { setForm(f => ({ ...f, [key]: val })) }
  function getMeta(s: string): SeasonMeta { return meta[s] ?? { name: s, icon: 'trophy' } }
  function gameCount(s: string) { return games.filter(g => (g.season ?? '') === s && !g.scheduled).length }
  function switchActive(s: string) { setActiveSeason(s); setActive(s) }

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => setLogoCropSrc(ev.target?.result as string)
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  function handleCropConfirm(blob: Blob, dataUrl: string) {
    setPendingLogoBlob(blob)
    setLogoPreview(dataUrl)
    setRemoveLogoFlag(false)
    setLogoCropSrc(null)
  }

  function handleRemoveLogo() {
    setLogoPreview(null); setPendingLogoBlob(null); setRemoveLogoFlag(true)
  }

  async function handleSave() {
    const name = form.name.trim()
    if (!name) { setSaveError('Please enter a season name'); return }
    if (!user) return
    setSaveError(null)
    setSaving(true)
    try {
      let logoUrl: string | undefined = editingKey ? getMeta(editingKey).logoUrl : undefined

      if (pendingLogoBlob) {
        const supabase = getSupabase()
        const path = logoPath(user.uid, name)
        await supabase.storage.from('team-logos').upload(path, pendingLogoBlob, { upsert: true, contentType: 'image/jpeg' })
        logoUrl = supabase.storage.from('team-logos').getPublicUrl(path).data.publicUrl
      } else if (removeLogoFlag) {
        const oldName = editingKey ?? name
        try { await getSupabase().storage.from('team-logos').remove([logoPath(user.uid, oldName)]) } catch { /* ok */ }
        logoUrl = undefined
      }

      const newMeta: SeasonMeta = JSON.parse(JSON.stringify({
        name, icon: form.icon,
        teamName:      form.teamName.trim()     || undefined,
        jerseyNumber:  form.jerseyNumber.trim() || undefined,
        startDate:     form.startDate           || undefined,
        endDate:       form.endDate             || undefined,
        logoUrl,
        hideOpponents: hideOpponents            || undefined,
      }))

      if (editingKey) {
        if (editingKey !== name) {
          const seasonGames = games.filter(g => (g.season ?? '') === editingKey)
          await Promise.all(seasonGames.map(g => upsertGame({ ...g, season: name })))
        }
        const updated = seasons.map(s => s === editingKey ? name : s)
        const m2 = { ...meta }
        if (editingKey !== name) delete m2[editingKey]
        m2[name] = newMeta
        await saveSeasonsList(updated)
        await saveSeasonMeta(m2)
        if (active === editingKey) setActiveSeason(name)
      } else {
        const updated = [...new Set([...seasons, name])]
        const m2 = { ...meta, [name]: newMeta }
        await saveSeasonsList(updated)
        await saveSeasonMeta(m2)
        setActiveSeason(name)
      }
      router.back()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed — check your connection and try again')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteSeason() {
    if (!editingKey || !user) return
    setSaving(true)
    try {
      const seasonGames = games.filter(g => (g.season ?? '') === editingKey)
      await Promise.all(seasonGames.map(g => deleteGame(user.uid, g.id)))

      const m = getMeta(editingKey)
      if (m.logoUrl) {
        try { await getSupabase().storage.from('team-logos').remove([logoPath(user.uid, editingKey)]) } catch { /* ok */ }
      }

      const updated = seasons.filter(x => x !== editingKey)
      const m2 = { ...meta }
      delete m2[editingKey]
      await saveSeasonsList(updated)
      await saveSeasonMeta(m2)
      if (editingKey === active) setActiveSeason(updated[0] ?? '')
      router.back()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Delete failed — check your connection and try again')
    } finally {
      setSaving(false)
    }
  }

  function exportSeason() {
    if (!editingKey) return
    const seasonGames = games.filter(g => (g.season ?? '') === editingKey && !g.scheduled)
    const pct = (m: number, a: number) => a > 0 ? `${Math.round(m / a * 100)}%` : ''
    const rows: string[][] = [['Date','Opponent','Result','My Score','Opp Score','PTS','FG%','3PT%','2PT%','FT%','AST','TO','STL','BLK','REB']]
    for (const g of seasonGames) {
      const summary = getGameSummary(g)
      const result = g.myTeamScore && g.opponentScore
        ? (Number(g.myTeamScore) > Number(g.opponentScore) ? 'W' : Number(g.myTeamScore) < Number(g.opponentScore) ? 'L' : 'D')
        : ''
      rows.push([
        new Date(g.date).toLocaleDateString('en-US'), g.name, result,
        g.myTeamScore?.toString() ?? '', g.opponentScore?.toString() ?? '',
        summary.points.toString(), pct(summary.fgMade, summary.fgAttempt), pct(summary.threeMade, summary.threeAttempt), pct(summary.twoMade, summary.twoAttempt), pct(summary.ftMade, summary.ftAttempt),
        summary.assists.toString(), summary.turnovers.toString(), summary.steals.toString(), summary.blocks.toString(), summary.rebounds.toString(),
      ])
    }
    const csv  = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = `${editingKey.replace(/\s+/g, '-')}-games.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  if (loading || fetching) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
      <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: ACCENT, borderTopColor: 'transparent' }} />
    </div>
  )

  return (
    <div className="max-w-lg mx-auto flex flex-col" style={{ minHeight: '100dvh', background: '#0d0d0d', overflowX: 'hidden' }}>

      {/* Header */}
      <div className="relative flex items-center justify-center px-4 pt-14 pb-4 flex-shrink-0">
        <button onClick={() => router.back()} aria-label="Close" className="hd-tap absolute left-4" style={{ color: '#fff' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <h1 className="text-xl font-black text-white">{editingKey ? 'Edit Season' : 'New Season'}</h1>
      </div>
      <div className="flex-shrink-0" style={{ height: 1, background: '#1a1a1a' }} />

      {/* Scroll area */}
      <div className="no-scrollbar overflow-y-auto px-4 pt-5 space-y-5 pb-6" style={{ flex: '1 1 0%', minHeight: 0, overflowX: 'hidden' }}>

        {/* Team Logo */}
        <div>
          <p className="text-xs font-black tracking-widest mb-3" style={{ color: 'var(--hd-subtle)' }}>
            TEAM LOGO <span style={{ color: 'var(--hd-subtle)' }}>· OPTIONAL</span>
          </p>
          <div className="flex items-center gap-4">
            <button onClick={() => logoInputRef.current?.click()} aria-label={logoPreview ? 'Change team logo' : 'Upload team logo'}
              style={{ width: 80, height: 80, borderRadius: 18, overflow: 'hidden', flexShrink: 0, background: 'rgba(255,145,89,0.08)', border: `1.5px dashed ${logoPreview ? 'transparent' : 'rgba(255,145,89,0.3)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
              {logoPreview
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logoPreview} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgba(255,145,89,0.5)" strokeWidth="1.5" strokeLinecap="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              }
            </button>
            <div>
              <button onClick={() => logoInputRef.current?.click()} className="h-11" style={{ fontSize: 14, color: ACCENT, fontWeight: 700 }}>
                {logoPreview ? 'Change Logo' : 'Upload Logo'}
              </button>
              <p style={{ fontSize: 12, color: 'var(--hd-subtle)', marginTop: 3 }}>
                {logoPreview ? 'Tap to change' : 'Tap the square to upload'}
              </p>
              {logoPreview && (
                <button onClick={handleRemoveLogo} className="h-11" style={{ fontSize: 14, color: '#ff5252', display: 'block' }}>
                  Remove
                </button>
              )}
            </div>
          </div>
          <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
        </div>

        {/* Season Name */}
        <div>
          <p className="text-xs font-black tracking-widest mb-2" style={{ color: 'var(--hd-subtle)' }}>SEASON NAME</p>
          <input value={form.name} onChange={e => setF('name', e.target.value)}
            placeholder="e.g. 2025 Spring" maxLength={18}
            className="w-full px-4 py-3.5 rounded-2xl text-white focus:outline-none"
            style={{ background: '#141414', border: '1px solid #222', fontSize: 16 }} />
        </div>

        {/* Active Season toggle */}
        {editingKey && (
          <button
            onClick={() => { if (editingKey !== active) switchActive(editingKey) }}
            className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl"
            style={{ background: editingKey === active ? 'rgba(255,145,89,0.08)' : '#141414', border: `1.5px solid ${editingKey === active ? 'rgba(255,145,89,0.3)' : '#222'}` }}>
            <div>
              <p className="font-black text-white text-left" style={{ fontSize: 14 }}>Active Season</p>
              <p className="text-left" style={{ fontSize: 12, color: 'var(--hd-subtle)', marginTop: 2 }}>
                {editingKey === active ? 'Currently active — games logged here' : 'Tap to set as active season'}
              </p>
            </div>
            <div className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center"
              style={{ border: `2px solid ${editingKey === active ? ACCENT : '#444'}`, background: editingKey === active ? ACCENT : 'transparent' }}>
              {editingKey === active && <div className="w-2 h-2 rounded-full" style={{ background: '#000' }} />}
            </div>
          </button>
        )}

        {/* Don't track opponents toggle */}
        <button
          onClick={() => setHideOpponents(!hideOpponents)}
          className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl"
          style={{ background: hideOpponents ? 'rgba(255,145,89,0.08)' : '#141414', border: `1.5px solid ${hideOpponents ? 'rgba(255,145,89,0.3)' : '#222'}` }}>
          <div>
            <p className="font-black text-white text-left" style={{ fontSize: 14 }}>Don&apos;t track opponents</p>
            <p className="text-left" style={{ fontSize: 12, color: 'var(--hd-subtle)', marginTop: 2 }}>
              For leagues where teams use numbers — opponents won&apos;t appear in the opponents list
            </p>
          </div>
          <div className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center ml-3"
            style={{ border: `2px solid ${hideOpponents ? ACCENT : '#444'}`, background: hideOpponents ? ACCENT : 'transparent' }}>
            {hideOpponents && <div className="w-2 h-2 rounded-full" style={{ background: '#000' }} />}
          </div>
        </button>

        {/* Team Name */}
        <div>
          <p className="text-xs font-black tracking-widest mb-2" style={{ color: 'var(--hd-subtle)' }}>TEAM NAME <span style={{ color: 'var(--hd-subtle)' }}>· OPTIONAL</span></p>
          <input value={form.teamName} onChange={e => setF('teamName', e.target.value)}
            placeholder="e.g. City Ballers" maxLength={13}
            className="w-full px-4 py-3.5 rounded-2xl text-white focus:outline-none"
            style={{ background: '#141414', border: '1px solid #222', fontSize: 16 }} />
        </div>

        {/* Jersey Number */}
        <div>
          <p className="text-xs font-black tracking-widest mb-2" style={{ color: 'var(--hd-subtle)' }}>JERSEY NUMBER <span style={{ color: 'var(--hd-subtle)' }}>· OPTIONAL</span></p>
          <input value={form.jerseyNumber} onChange={e => setF('jerseyNumber', e.target.value.replace(/\D/g, '').slice(0, 2))}
            placeholder="e.g. 23" inputMode="numeric"
            className="w-full px-4 py-3.5 rounded-2xl text-white focus:outline-none"
            style={{ background: '#141414', border: '1px solid #222', fontSize: 16 }} />
        </div>

        {/* Date Range */}
        <div>
          <p className="text-xs font-black tracking-widest mb-2" style={{ color: 'var(--hd-subtle)' }}>DATE RANGE <span style={{ color: 'var(--hd-subtle)' }}>· OPTIONAL</span></p>
          <div className="flex gap-2">
            <div className="flex-1">
              <p className="text-xs font-black tracking-widest mb-1.5" style={{ color: 'var(--hd-subtle)' }}>START</p>
              <input type="date" value={form.startDate} onChange={e => setF('startDate', e.target.value)}
                className="w-full min-w-0 px-2 py-3 rounded-xl text-white focus:outline-none"
                style={{ background: '#141414', border: '1px solid #222', fontSize: 16, colorScheme: 'dark' }} />
            </div>
            <div className="flex-1">
              <p className="text-xs font-black tracking-widest mb-1.5" style={{ color: 'var(--hd-subtle)' }}>END</p>
              <input type="date" value={form.endDate} onChange={e => setF('endDate', e.target.value)}
                className="w-full min-w-0 px-2 py-3 rounded-xl text-white focus:outline-none"
                style={{ background: '#141414', border: '1px solid #222', fontSize: 16, colorScheme: 'dark' }} />
            </div>
          </div>
        </div>

        {/* Icon picker */}
        <div>
          <p className="text-xs font-black tracking-widest mb-1" style={{ color: 'var(--hd-subtle)' }}>
            ICON {logoPreview && <span style={{ color: 'var(--hd-subtle)' }}>· FALLBACK WHEN NO LOGO</span>}
          </p>
          <div className="grid grid-cols-5 gap-2 mt-2">
            {ICON_KEYS.map(key => (
              <button key={key} onClick={() => setF('icon', key)} aria-label={`${key.replace('-', ' ')} icon`} aria-pressed={form.icon === key}
                className="flex items-center justify-center rounded-xl"
                style={{ height: 48, background: form.icon === key ? 'rgba(255,145,89,0.15)' : '#141414', border: `1.5px solid ${form.icon === key ? ACCENT : '#222'}`, padding: 8 }}>
                <SeasonIconSVG icon={key} color={form.icon === key ? ACCENT : 'var(--hd-muted)'} size={20} />
              </button>
            ))}
          </div>
        </div>

        {/* Export */}
        {editingKey && (
          <button onClick={exportSeason}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-sm"
            style={{ background: 'rgba(74,197,80,0.08)', color: '#4caf50', border: '1px solid rgba(74,197,80,0.2)' }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Export to CSV
          </button>
        )}

        {/* Delete confirm panel */}
        {editingKey && showDeleteConfirm && (
          <div style={{ borderRadius: 18, background: 'rgba(255,50,50,0.05)', border: '1px solid rgba(255,82,82,0.25)', padding: '16px' }}>
            <p className="font-black inline-flex items-center gap-1.5" style={{ fontSize: 13, color: '#ff5252' }}>
              <AlertIcon size={15} strokeWidth={2.2} /> Permanently delete:
            </p>
            <div className="mt-2 space-y-1">
              <p style={{ fontSize: 13, color: '#ff7070' }}>
                · <span className="font-black">{gameCount(editingKey)} game{gameCount(editingKey) !== 1 ? 's' : ''}</span> and all their recorded data
              </p>
              {getMeta(editingKey).logoUrl && (
                <p style={{ fontSize: 13, color: '#ff7070' }}>· Team logo</p>
              )}
            </div>
            <p className="mt-2" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>This cannot be undone.</p>
            <button onClick={exportSeason} className="flex items-center gap-1.5 mt-3" style={{ fontSize: 12, color: '#4caf50', fontWeight: 700 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Export backup first
            </button>
            <p className="mt-4 mb-1.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
              Type <span className="font-black" style={{ color: '#fff' }}>{editingKey}</span> to confirm:
            </p>
            <input
              value={deleteConfirmInput}
              onChange={e => setDeleteConfirmInput(e.target.value)}
              placeholder={editingKey}
              className="w-full px-3 py-2.5 rounded-xl text-white focus:outline-none"
              style={{ background: '#111', border: '1px solid rgba(255,82,82,0.3)', fontSize: 16 }}
            />
            <div className="flex gap-2 mt-3">
              <button onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmInput('') }}
                className="flex-1 py-3 rounded-xl font-black text-sm"
                style={{ background: '#1a1a1a', color: 'var(--hd-subtle)' }}>
                Cancel
              </button>
              <button
                onClick={handleDeleteSeason}
                disabled={deleteConfirmInput !== editingKey || saving}
                className="flex-1 py-3 rounded-xl font-black text-sm transition-opacity"
                style={{ background: deleteConfirmInput === editingKey ? '#ff3333' : '#2a1010', color: deleteConfirmInput === editingKey ? '#fff' : '#552222', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Deleting…' : 'Delete All'}
              </button>
            </div>
          </div>
        )}

        {/* Delete button */}
        {editingKey && !showDeleteConfirm && (
          <div style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
            <button type="button" onClick={() => setShowDeleteConfirm(true)}
              className="w-full py-3.5 rounded-2xl font-black text-sm"
              style={{ color: '#ff5252', background: 'rgba(255,82,82,0.07)', border: '1px solid rgba(255,82,82,0.18)' }}>
              Delete Season
            </button>
          </div>
        )}
      </div>

      {/* Save footer */}
      {!showDeleteConfirm && (
        <div className="flex-shrink-0 px-4 pt-3 space-y-2" style={{ borderTop: '1px solid #1a1a1a', paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          {saveError && (
            <p className="text-center text-sm font-bold" style={{ color: '#ff5252' }}>{saveError}</p>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-2"
            style={{ background: ACCENT, color: '#000', opacity: saving ? 0.6 : 1 }}>
            {saving ? (
              <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: '#000', borderTopColor: 'transparent' }} />
            ) : (
              <TrophyIcon color="#000" size={18} />
            )}
            {saving ? 'Saving…' : editingKey ? 'Save Changes' : 'Create Season'}
          </button>
        </div>
      )}

      {/* Logo cropper overlay */}
      {logoCropSrc && (
        <LogoCropper
          src={logoCropSrc}
          onConfirm={handleCropConfirm}
          onCancel={() => setLogoCropSrc(null)}
        />
      )}
    </div>
  )
}

export default function SeasonEditPage() {
  return (
    <Suspense>
      <SeasonEditInner />
    </Suspense>
  )
}

// ── Logo Crop UI ───────────────────────────────────────────────────────────────
function LogoCropper({ src, onConfirm, onCancel }: {
  src: string
  onConfirm: (blob: Blob, dataUrl: string) => void
  onCancel: () => void
}) {
  const imgRef        = useRef<HTMLImageElement>(null)
  const frameRef      = useRef<HTMLDivElement>(null)
  const [scale,       setScale]       = useState(1)
  const [baseScale,   setBaseScale]   = useState(1)
  const [offsetX,     setOffsetX]     = useState(0)
  const [offsetY,     setOffsetY]     = useState(0)
  const [loaded,      setLoaded]      = useState(false)

  const dragRef  = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const pinchRef = useRef<number | null>(null)
  const stateRef = useRef({ scale: 1, baseScale: 1, offsetX: 0, offsetY: 0 })

  useEffect(() => { stateRef.current = { scale, baseScale, offsetX, offsetY } }, [scale, baseScale, offsetX, offsetY])

  function clamp(ox: number, oy: number, s: number, natW: number, natH: number) {
    const maxX = Math.max(0, natW * s / 2 - CROP_SIZE / 2)
    const maxY = Math.max(0, natH * s / 2 - CROP_SIZE / 2)
    return { x: Math.max(-maxX, Math.min(maxX, ox)), y: Math.max(-maxY, Math.min(maxY, oy)) }
  }

  function onLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget
    const bs  = Math.max(CROP_SIZE / img.naturalWidth, CROP_SIZE / img.naturalHeight)
    setBaseScale(bs); setScale(bs); setOffsetX(0); setOffsetY(0); setLoaded(true)
  }

  function onMouseDown(e: React.MouseEvent) {
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY }
  }
  function onMouseMove(e: React.MouseEvent) {
    if (!dragRef.current || !imgRef.current) return
    const { x, y, ox, oy } = dragRef.current
    const c = clamp(ox + e.clientX - x, oy + e.clientY - y, scale, imgRef.current.naturalWidth, imgRef.current.naturalHeight)
    setOffsetX(c.x); setOffsetY(c.y)
  }
  function onMouseUp() { dragRef.current = null }

  function onWheel(e: React.WheelEvent) {
    if (!imgRef.current) return
    const factor   = e.deltaY < 0 ? 1.1 : 0.9
    const newScale = Math.max(baseScale, Math.min(baseScale * 5, scale * factor))
    const c = clamp(offsetX, offsetY, newScale, imgRef.current.naturalWidth, imgRef.current.naturalHeight)
    setScale(newScale); setOffsetX(c.x); setOffsetY(c.y)
  }

  const handleTouchMove = useCallback((e: TouchEvent) => {
    e.preventDefault()
    const img = imgRef.current
    if (!img) return
    const { scale: s, baseScale: bs, offsetX: ox, offsetY: oy } = stateRef.current
    if (e.touches.length === 1 && dragRef.current) {
      const c = clamp(dragRef.current.ox + e.touches[0].clientX - dragRef.current.x, dragRef.current.oy + e.touches[0].clientY - dragRef.current.y, s, img.naturalWidth, img.naturalHeight)
      setOffsetX(c.x); setOffsetY(c.y)
    } else if (e.touches.length === 2 && pinchRef.current !== null) {
      const dist   = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
      const factor = dist / pinchRef.current
      pinchRef.current = dist
      const newScale = Math.max(bs, Math.min(bs * 5, s * factor))
      const c = clamp(ox, oy, newScale, img.naturalWidth, img.naturalHeight)
      setScale(newScale); setOffsetX(c.x); setOffsetY(c.y)
    }
  }, [])

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    el.addEventListener('touchmove', handleTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', handleTouchMove)
  }, [handleTouchMove])

  function onTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 1) {
      dragRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, ox: offsetX, oy: offsetY }
    } else if (e.touches.length === 2) {
      pinchRef.current = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    }
  }
  function onTouchEnd() { dragRef.current = null; pinchRef.current = null }

  function handleSlider(val: number) {
    if (!imgRef.current) return
    const newScale = baseScale + (val / 100) * baseScale * 4
    const c = clamp(offsetX, offsetY, newScale, imgRef.current.naturalWidth, imgRef.current.naturalHeight)
    setScale(newScale); setOffsetX(c.x); setOffsetY(c.y)
  }

  function confirm() {
    const img = imgRef.current
    if (!img) return
    const canvas  = document.createElement('canvas')
    canvas.width  = OUT_SIZE; canvas.height = OUT_SIZE
    const ctx     = canvas.getContext('2d')!
    const imgLeft = CROP_SIZE / 2 + offsetX - img.naturalWidth  * scale / 2
    const imgTop  = CROP_SIZE / 2 + offsetY - img.naturalHeight * scale / 2
    ctx.drawImage(img, -imgLeft / scale, -imgTop / scale, CROP_SIZE / scale, CROP_SIZE / scale, 0, 0, OUT_SIZE, OUT_SIZE)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    canvas.toBlob(blob => { if (blob) onConfirm(blob, dataUrl) }, 'image/jpeg', 0.85)
  }

  const sliderVal = baseScale > 0 ? Math.round(((scale - baseScale) / (baseScale * 4)) * 100) : 0

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center" style={{ background: 'rgba(0,0,0,0.97)', maxWidth: 512, margin: '0 auto' }}>
      <p className="font-black text-white text-lg mb-6">Adjust Logo</p>
      <div
        ref={frameRef}
        style={{ width: CROP_SIZE, height: CROP_SIZE, borderRadius: 24, overflow: 'hidden', position: 'relative', cursor: 'grab', border: `2px solid rgba(255,145,89,0.4)`, userSelect: 'none', touchAction: 'none' }}
        onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp}
        onWheel={onWheel}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef} src={src} alt="" onLoad={onLoad} draggable={false}
          style={{ position: 'absolute', top: '50%', left: '50%', maxWidth: 'none', maxHeight: 'none', pointerEvents: 'none',
            transform: loaded ? `translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px)) scale(${scale})` : 'translate(-50%,-50%)',
            transformOrigin: 'center center' }}
        />
      </div>
      <div className="flex items-center gap-3 mt-5 w-full px-10" style={{ maxWidth: CROP_SIZE + 80 }}>
        <span style={{ fontSize: 18, color: 'var(--hd-subtle)', lineHeight: 1 }}>−</span>
        <input type="range" min={0} max={100} step={1} value={sliderVal}
          onChange={e => handleSlider(parseInt(e.target.value))}
          className="flex-1" style={{ accentColor: ACCENT }} />
        <span style={{ fontSize: 18, color: 'var(--hd-subtle)', lineHeight: 1 }}>+</span>
      </div>
      <div className="flex gap-3 mt-6 w-full px-6" style={{ maxWidth: CROP_SIZE + 80 }}>
        <button onClick={onCancel} className="flex-1 py-3.5 rounded-2xl font-black" style={{ background: '#1a1a1a', color: '#888' }}>Cancel</button>
        <button onClick={confirm}  className="flex-1 py-3.5 rounded-2xl font-black text-black" style={{ background: ACCENT }}>Use Photo</button>
      </div>
    </div>
  )
}

// ── Season icon renderer ───────────────────────────────────────────────────────
function SeasonIconSVG({ icon, color, size = 20 }: { icon: string; color: string; size?: number }) {
  const v = { width: size, height: size, viewBox: '0 0 24 24' }
  const p = { fill: 'none' as const, stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (icon) {
    case 'basketball':     return <svg {...v}><circle cx="12" cy="12" r="10" {...p}/><path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07" {...p}/><path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07" {...p}/><line x1="2" y1="12" x2="22" y2="12" {...p}/></svg>
    case 'trophy':         return <TrophyIcon color={color} size={size} />
    case 'award':          return <svg {...v}><circle cx="12" cy="8" r="6" {...p}/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" {...p}/></svg>
    case 'star':           return <svg {...v}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill={color} stroke="none"/></svg>
    case 'basketball-x':  return <svg {...v}><circle cx="12" cy="12" r="10" {...p}/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" {...p}/><line x1="2" y1="12" x2="22" y2="12" {...p}/></svg>
    case 'medal':          return <svg {...v}><circle cx="12" cy="15" r="5" {...p}/><path d="M8.21 13.89L7 23l5-3 5 3-1.21-9.11" {...p}/><path d="M15 7l-3-5-3 5" {...p}/></svg>
    case 'flag':           return <svg {...v}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" {...p}/><line x1="4" y1="22" x2="4" y2="15" {...p}/></svg>
    case 'diamond':        return <svg {...v}><path d="M6 3h12l4 6-10 13L2 9z" {...p}/><path d="M2 9h20" {...p}/></svg>
    case 'shield-check':   return <svg {...v}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...p}/><polyline points="9 12 11 14 15 10" {...p}/></svg>
    case 'flame':          return <svg {...v}><path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 01-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z" {...p}/></svg>
    case 'zap':            return <svg {...v}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" fill={color} stroke="none"/></svg>
    case 'hoop':           return <svg {...v}><ellipse cx="12" cy="10" rx="7" ry="2.5" {...p}/><path d="M5 10Q7 18 12 19Q17 18 19 10" {...p}/></svg>
    case 'whistle':        return <svg {...v}><circle cx="9" cy="14" r="4" {...p}/><path d="M13 14h7M18 11l2-4" {...p}/></svg>
    case 'jersey':         return <svg {...v}><path d="M4 4l3-2h10l3 2-2 4H15v13H9V8H6L4 4z" {...p}/><path d="M9 2c0 2 6 2 6 0" {...p}/></svg>
    default:               return <TrophyIcon color={color} size={size} />
  }
}

function TrophyIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 21h8M12 17v4" />
      <path d="M7 4h10l-1 7a5 5 0 0 1-8 0L7 4z" />
      <path d="M5 5H3a2 2 0 0 0 0 4h2" />
      <path d="M19 5h2a2 2 0 0 1 0 4h-2" />
    </svg>
  )
}
