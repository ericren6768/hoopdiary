'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { toDateKey } from '@/lib/dateKey'
import { getSupabase } from '@/lib/supabase'

const POSITIONS = [
  'Point Guard', 'Shooting Guard', 'Small Forward',
  'Power Forward', 'Center', 'Combo Guard',
  'Swingman', 'Stretch Four', 'Point Center',
]

const ACCENT    = '#ff9159'
const CROP_SIZE = 280
const OUT_SIZE  = 400

function decodeImageUrl(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve()
      else reject(new Error('Image has no readable dimensions'))
    }
    img.onerror = () => reject(new Error('Image could not be decoded'))
    img.src = url
  })
}

export default function ProfilePage() {
  const { user }  = useAuth()
  const router    = useRouter()
  const avatarRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState('')
  const [position,    setPosition]    = useState('')
  const [basketballStartedOn, setBasketballStartedOn] = useState('')
  const [avatar,      setAvatar]      = useState<string | null>(null)
  const [saving,      setSaving]      = useState(false)
  const [saved,       setSaved]       = useState(false)
  const [loading,     setLoading]     = useState(true)
  const [cropSrc,     setCropSrc]     = useState<string | null>(null)
  const [error,       setError]       = useState('')
  const pendingBlob = useRef<Blob | null>(null)
  const cropObjectUrl = useRef<string | null>(null)

  function revokeCropObjectUrl() {
    if (!cropObjectUrl.current) return
    URL.revokeObjectURL(cropObjectUrl.current)
    cropObjectUrl.current = null
  }

  function closeCropper() {
    setCropSrc(null)
    revokeCropObjectUrl()
  }

  async function saveProfile(options: { avatarBlob?: Blob | null; closeAfterSave?: boolean } = {}) {
    if (!user) return
    const previousAvatar = avatar
    setSaving(true)
    setError('')
    try {
      const supabase = getSupabase()
      let avatarUrl: string | null = avatar

      if (options.avatarBlob) {
        const path = `${user.uid}/avatar.jpg`
        const { error: uploadError } = await supabase.storage.from('avatars').upload(path, options.avatarBlob, {
          upsert: true,
          contentType: 'image/jpeg',
          cacheControl: '3600',
        })
        if (uploadError) throw uploadError
        const publicUrl = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
        avatarUrl = `${publicUrl}?v=${Date.now()}`
        pendingBlob.current = null
        setAvatar(avatarUrl)
      } else if (!avatar) {
        await supabase.storage.from('avatars').remove([`${user.uid}/avatar.jpg`])
        avatarUrl = null
      }

      const { error: updateError } = await supabase.from('users').update({
        display_name: displayName.trim(),
        position,
        basketball_started_on: basketballStartedOn || null,
        avatar: avatarUrl,
      }).eq('id', user.uid)
      if (updateError) throw updateError

      localStorage.setItem(`hd_name_${user.uid}`, displayName.trim())
      localStorage.setItem(`hd_pos_${user.uid}`, position)
      if (basketballStartedOn) localStorage.setItem(`hd_basketball_started_on_${user.uid}`, basketballStartedOn)
      else localStorage.removeItem(`hd_basketball_started_on_${user.uid}`)
      if (avatarUrl) localStorage.setItem(`hd_avatar_${user.uid}`, avatarUrl)
      else localStorage.removeItem(`hd_avatar_${user.uid}`)

      setSaved(true)
      if (options.closeAfterSave) {
        setTimeout(() => { setSaved(false); router.back() }, 1200)
      } else {
        setTimeout(() => setSaved(false), 1600)
      }
    } catch {
      if (options.avatarBlob) {
        setAvatar(previousAvatar)
        pendingBlob.current = null
      }
      setError('Could not save profile. Please try again after the photo finishes loading on your phone.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (!user) return
    async function load() {
      try {
        const { data } = await getSupabase()
          .from('users').select('display_name, position, basketball_started_on, avatar').eq('id', user!.uid).single()
        if (data) {
          setDisplayName(data.display_name ?? user!.displayName ?? '')
          setPosition(data.position ?? '')
          setBasketballStartedOn(data.basketball_started_on ?? '')
          setAvatar(data.avatar ?? null)
        } else {
          setDisplayName(user!.displayName ?? '')
        }
      } catch {
        setDisplayName(localStorage.getItem(`hd_name_${user!.uid}`) ?? user!.displayName ?? '')
        setPosition(localStorage.getItem(`hd_pos_${user!.uid}`) ?? '')
        setBasketballStartedOn(localStorage.getItem(`hd_basketball_started_on_${user!.uid}`) ?? '')
        setAvatar(localStorage.getItem(`hd_avatar_${user!.uid}`) ?? null)
      }
      setLoading(false)
    }
    load()
  }, [user])

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    try {
      if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
      const objectUrl = URL.createObjectURL(file)
      try {
        await decodeImageUrl(objectUrl)
      } catch {
        URL.revokeObjectURL(objectUrl)
        throw new Error('This photo could not be loaded. If it is from Google Photos, open or download it locally first, then choose it again.')
      }
      revokeCropObjectUrl()
      cropObjectUrl.current = objectUrl
      setCropSrc(objectUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this photo. Please try another image.')
    } finally {
      e.target.value = ''
    }
  }

  function handleCropConfirm(blob: Blob, dataUrl: string) {
    pendingBlob.current = blob
    setAvatar(dataUrl)
    closeCropper()
    void saveProfile({ avatarBlob: blob })
  }

  async function handleSave() {
    await saveProfile({ avatarBlob: pendingBlob.current, closeAfterSave: true })
  }

  const initial = (displayName || user?.displayName || user?.email || 'P')[0].toUpperCase()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#121212' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: ACCENT, borderTopColor: 'transparent' }} />
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-6 pb-12" style={{ minHeight: '100vh', background: '#121212' }}>

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-black text-white">Player Profile</h1>
        <button onClick={() => router.back()} aria-label="Close profile" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: 'var(--hd-muted)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Avatar row */}
      <div className="flex items-center gap-4 mb-6">
        <div className="relative flex-shrink-0">
          <button onClick={() => avatarRef.current?.click()} aria-label="Choose profile photo" className="block">
            <div className="w-20 h-20 rounded-full overflow-hidden" style={{ border: '2.5px solid rgba(255,145,89,0.5)' }}>
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center font-black text-3xl"
                  style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)', color: '#000' }}>
                  {initial}
                </div>
              )}
            </div>
          </button>
          <button onClick={() => avatarRef.current?.click()}
            aria-label="Change profile photo"
            className="hd-tap absolute bottom-0 right-0 w-7 h-7 rounded-full flex items-center justify-center"
            style={{ background: ACCENT, border: '2px solid #121212' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
              <circle cx="12" cy="13" r="4"/>
            </svg>
          </button>
          <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
        </div>

        <div>
          <p className="text-xl font-black text-white">{displayName || 'Player'}</p>
          {avatar && (
            <button onClick={() => { setAvatar(null); pendingBlob.current = null }} aria-label="Remove profile photo" className="mt-1.5">
              <span className="text-sm font-semibold" style={{ color: ACCENT }}>Remove Photo</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-2xl px-4 py-3 text-sm font-semibold"
          style={{ background: 'rgba(248,113,113,0.1)', color: '#f87171', border: '1px solid rgba(248,113,113,0.24)' }}>
          {error}
        </div>
      )}

      {/* Fields */}
      <div className="space-y-5">
        <div>
          <label className="block text-sm font-semibold mb-2" style={{ color: 'var(--hd-muted)' }}>Player Name</label>
          <input
            value={displayName}
            onChange={e => setDisplayName(e.target.value)}
            placeholder="Your name"
            className="w-full px-4 py-3.5 rounded-2xl text-white font-semibold focus:outline-none"
            style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.12)' }}
          />
        </div>

        <div>
          <label className="block text-sm font-semibold mb-3" style={{ color: 'var(--hd-muted)' }}>Position</label>
          <div className="flex flex-wrap gap-2">
            {POSITIONS.map(p => (
              <button key={p} onClick={() => setPosition(prev => prev === p ? '' : p)}
                aria-pressed={position === p}
                className="px-3 h-11 rounded-xl text-sm font-semibold transition-colors"
                style={{
                  background: position === p ? 'rgba(255,145,89,0.12)' : '#1a1a1a',
                  border: `1px solid ${position === p ? ACCENT : 'rgba(255,255,255,0.12)'}`,
                  color: position === p ? ACCENT : 'var(--hd-subtle)',
                }}>
                {p}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-2" style={{ color: 'var(--hd-muted)' }}>Started Playing</label>
          <input
            type="date"
            value={basketballStartedOn}
            onChange={e => setBasketballStartedOn(e.target.value)}
            max={toDateKey()}
            className="w-full px-4 py-3.5 rounded-2xl text-white font-semibold focus:outline-none"
            style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.12)', colorScheme: 'dark' }}
          />
        </div>

        <div>
          <label className="block text-sm font-semibold mb-2" style={{ color: 'var(--hd-muted)' }}>Email</label>
          <div className="flex items-center gap-3 px-4 py-3.5 rounded-2xl" style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="1.8" strokeLinecap="round" style={{ flexShrink: 0 }}>
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
              <polyline points="22,6 12,13 2,6"/>
            </svg>
            <p className="text-sm" style={{ color: 'var(--hd-muted)' }}>{user?.email}</p>
          </div>
        </div>
      </div>

      <button onClick={handleSave} disabled={saving}
        className="w-full mt-8 py-4 rounded-2xl font-black text-black text-lg flex items-center justify-center gap-2 transition-opacity"
        style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)', opacity: saving ? 0.6 : 1 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
          <polyline points="17 21 17 13 7 13 7 21"/>
          <polyline points="7 3 7 8 15 8"/>
        </svg>
        {saved ? '✓ Saved!' : saving ? 'Saving…' : 'Save Profile'}
      </button>

      {/* Avatar cropper overlay */}
      {cropSrc && (
        <AvatarCropper
          src={cropSrc}
          onConfirm={handleCropConfirm}
          onCancel={closeCropper}
          onError={message => setError(message)}
        />
      )}
    </div>
  )
}

// ── Avatar Crop UI ─────────────────────────────────────────────────────────────
function AvatarCropper({ src, onConfirm, onCancel, onError }: {
  src: string
  onConfirm: (blob: Blob, dataUrl: string) => void
  onCancel: () => void
  onError: (message: string) => void
}) {
  const imgRef      = useRef<HTMLImageElement>(null)
  const frameRef    = useRef<HTMLDivElement>(null)
  const [scale,     setScale]     = useState(1)
  const [baseScale, setBaseScale] = useState(1)
  const [offsetX,   setOffsetX]   = useState(0)
  const [offsetY,   setOffsetY]   = useState(0)
  const [loaded,    setLoaded]    = useState(false)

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
    try {
      const canvas  = document.createElement('canvas')
      canvas.width  = OUT_SIZE; canvas.height = OUT_SIZE
      const ctx     = canvas.getContext('2d')!
      const imgLeft = CROP_SIZE / 2 + offsetX - img.naturalWidth  * scale / 2
      const imgTop  = CROP_SIZE / 2 + offsetY - img.naturalHeight * scale / 2
      ctx.drawImage(img, -imgLeft / scale, -imgTop / scale, CROP_SIZE / scale, CROP_SIZE / scale, 0, 0, OUT_SIZE, OUT_SIZE)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
      canvas.toBlob(blob => {
        if (!blob) {
          onError('Could not prepare this photo. Please try a different image.')
          return
        }
        onConfirm(blob, dataUrl)
      }, 'image/jpeg', 0.85)
    } catch {
      onError('Could not prepare this photo. Please try a different image.')
    }
  }

  const sliderVal = baseScale > 0 ? Math.round(((scale - baseScale) / (baseScale * 4)) * 100) : 0

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center" style={{ background: 'rgba(0,0,0,0.97)', maxWidth: 512, margin: '0 auto' }}>
      <p className="font-black text-white text-lg mb-6">Adjust Photo</p>

      {/* Circular crop frame */}
      <div
        ref={frameRef}
        style={{ width: CROP_SIZE, height: CROP_SIZE, borderRadius: '50%', overflow: 'hidden', position: 'relative', cursor: 'grab', border: `3px solid rgba(255,145,89,0.5)`, userSelect: 'none', touchAction: 'none' }}
        onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp}
        onWheel={onWheel}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef} src={src} alt="" onLoad={onLoad}
          onError={() => onError('This photo could not be loaded. If it is from Google Photos, open or download it locally first, then choose it again.')}
          draggable={false}
          style={{ position: 'absolute', top: '50%', left: '50%', maxWidth: 'none', maxHeight: 'none', pointerEvents: 'none',
            transform: loaded ? `translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px)) scale(${scale})` : 'translate(-50%,-50%)',
            transformOrigin: 'center center' }}
        />
      </div>

      {/* Zoom slider */}
      <div className="flex items-center gap-3 mt-5 w-full px-10" style={{ maxWidth: CROP_SIZE + 80 }}>
        <span aria-hidden="true" style={{ fontSize: 18, color: 'var(--hd-muted)', lineHeight: 1 }}>−</span>
        <input type="range" min={0} max={100} step={1} value={sliderVal}
          aria-label="Zoom profile photo"
          onChange={e => handleSlider(parseInt(e.target.value))}
          className="flex-1" style={{ accentColor: ACCENT }} />
        <span aria-hidden="true" style={{ fontSize: 18, color: 'var(--hd-muted)', lineHeight: 1 }}>+</span>
      </div>

      {/* Buttons */}
      <div className="flex gap-3 mt-6 w-full px-6" style={{ maxWidth: CROP_SIZE + 80 }}>
        <button onClick={onCancel} className="flex-1 py-3.5 rounded-2xl font-black" style={{ background: '#1a1a1a', color: 'var(--hd-muted)' }}>Cancel</button>
        <button onClick={confirm} disabled={!loaded} className="flex-1 py-3.5 rounded-2xl font-black text-black"
          style={{ background: ACCENT, opacity: loaded ? 1 : 0.55 }}>Use Photo</button>
      </div>
    </div>
  )
}
