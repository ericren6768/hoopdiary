'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import BottomSheet from '@/components/BottomSheet'
import { DRILL_LIBRARY, getDrillById } from '@/data/drills'
import { Drill, DrillCategory, DrillDifficulty, DailyPlan, PlannedDrill, TrainingTotals } from '@/types/training'
import { FEATURE_FLAGS } from '@/lib/featureFlags'
import {
  BuddyProfile, BuddyRequest, CHEER_TYPES, CheerType,
  getOrCreateInviteCode, getMyBuddyIdsWithDebug, findUserByInviteCode,
  sendBuddyRequest, acceptBuddyRequest, rejectBuddyRequest,
  removeBuddy, loadBuddyProfiles, syncTrainingStats, sendBump, getSentCheersToday,
} from '@/lib/buddies'
import { getSupabase } from '@/lib/supabase'
import { syncPlan, syncLog, hydrateFromCloud } from '@/lib/training'
import {
  clearTrainingSessionDraft,
  createTrainingSessionDraft,
  finishTrainingSession,
  getTrainingSessionDraft,
  listTrainingSessionRecords,
  markTrainingDrillDone,
  saveTrainingSessionDraft,
  saveTrainingSessionRecord,
  skipTrainingDrill,
  type TrainingSessionDraft,
  type TrainingSessionRecord,
} from '@/lib/trainingSessions'
import {
  SHOOTING_VISION_TRAINING_MODULE,
} from '@/lib/visionTraining'
import {
  AssistIcon,
  BasketballIcon,
  CloseIcon,
  FlameIcon,
  HeartIcon,
  LightbulbIcon,
  RotateIcon,
  ShieldIcon,
  ShoeIcon,
  TrophyIcon,
  DumbbellIcon as TrainingIcon,
} from '@/components/AppIcons'

// ─── Constants ────────────────────────────────────────────────────────────────
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

const CATEGORY_META: Record<DrillCategory, { color: string }> = {
  Shooting:     { color: '#ff9159' },
  Dribbling:    { color: '#00eefc' },
  Defense:      { color: '#4caf50' },
  Conditioning: { color: '#ff5252' },
  Footwork:     { color: '#ab47bc' },
}

const DIFFICULTY_COLOR: Record<DrillDifficulty, string> = {
  Beginner:     '#4caf50',
  Intermediate: '#ff9159',
  Advanced:     '#ff5252',
}

type TabType = 'plan' | 'history' | 'buddies'
const VISIBLE_TABS: TabType[] = FEATURE_FLAGS.trainingCrew ? ['plan', 'history', 'buddies'] : ['plan', 'history']

const TRAINING_GOALS: Array<{
  label: string
  sub: string
  category: DrillCategory
  color: string
}> = [
  { label: 'Shooting', sub: 'Form, range, rhythm', category: 'Shooting', color: '#ff9159' },
  { label: 'Handle', sub: 'Control and pace', category: 'Dribbling', color: '#00eefc' },
  { label: 'Conditioning', sub: 'Engine and legs', category: 'Conditioning', color: '#ff5252' },
  { label: 'Game Prep', sub: 'Footwork and defense', category: 'Footwork', color: '#ab47bc' },
]

function CategoryIcon({ category, size = 22 }: { category?: DrillCategory; size?: number }) {
  if (category === 'Shooting') return <BasketballIcon size={size} strokeWidth={2} />
  if (category === 'Dribbling') return <RotateIcon size={size} strokeWidth={2} />
  if (category === 'Defense') return <ShieldIcon size={size} strokeWidth={2} />
  if (category === 'Conditioning') return <TrainingIcon size={size} strokeWidth={2} />
  if (category === 'Footwork') return <ShoeIcon size={size} strokeWidth={2} />
  return <TrainingIcon size={size} strokeWidth={2} />
}

function CheerIcon({ type, size = 22 }: { type?: CheerType; size?: number }) {
  if (type === 'fire') return <FlameIcon size={size} strokeWidth={2} />
  if (type === 'support') return <HeartIcon size={size} strokeWidth={2} />
  if (type === 'ball') return <BasketballIcon size={size} strokeWidth={2} />
  return <AssistIcon size={size} strokeWidth={2} />
}

function plannedDrillToDrill(pd: PlannedDrill): Drill | null {
  const drill = getDrillById(pd.drillId)
  if (drill) return drill
  if (!pd.customName) return null
  return {
    id: pd.drillId,
    name: pd.customName,
    durationMinutes: pd.customDuration ?? 5,
    category: 'Conditioning',
    difficulty: 'Intermediate',
    description: 'Custom training block.',
  }
}

// ─── Storage helpers (localStorage) ──────────────────────────────────────────
function toDateString(d: Date) {
  return d.toISOString().slice(0, 10)
}
function todayString() {
  return toDateString(new Date())
}
function getWeekDates(base: Date): Date[] {
  // Monday = index 0
  const dow = (base.getDay() + 6) % 7
  const mon = new Date(base)
  mon.setDate(base.getDate() - dow)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i); return d
  })
}

function loadPlan(date: string): DailyPlan {
  if (typeof window === 'undefined') return { date, drills: [] }
  try { return JSON.parse(localStorage.getItem(`hd_plan_${date}`) ?? 'null') ?? { date, drills: [] } }
  catch { return { date, drills: [] } }
}
function savePlan(plan: DailyPlan) {
  localStorage.setItem(`hd_plan_${plan.date}`, JSON.stringify(plan))
}
function addDrill(date: string, drillId: string): DailyPlan {
  const plan = loadPlan(date)
  if (plan.drills.some(d => d.drillId === drillId)) return plan
  plan.drills.push({ drillId, completed: false })
  savePlan(plan); return plan
}
function removeDrill(date: string, drillId: string): DailyPlan {
  const plan = loadPlan(date)
  plan.drills = plan.drills.filter(d => d.drillId !== drillId)
  savePlan(plan); return plan
}
function toggleDrill(date: string, drillId: string): DailyPlan {
  const plan = loadPlan(date)
  plan.drills = plan.drills.map(d =>
    d.drillId === drillId ? { ...d, completed: !d.completed, completedAt: !d.completed ? Date.now() : undefined } : d
  )
  if (plan.drills.every(d => d.completed) && plan.drills.length > 0) {
    // Log this session
    const logs = loadLogs(); const total = plan.drills.reduce((s, d) => s + (getDrillById(d.drillId)?.durationMinutes ?? d.customDuration ?? 0), 0)
    const entry = { date, drillsCompleted: plan.drills.filter(d => d.completed).length, drillsTotal: plan.drills.length, totalMinutes: total }
    if (!logs.find(l => l.date === date)) { logs.unshift(entry); saveLogs(logs) }
  }
  savePlan(plan); return plan
}

interface LogEntry { date: string; drillsCompleted: number; drillsTotal: number; totalMinutes: number }
function loadLogs(): LogEntry[] {
  try { return JSON.parse(localStorage.getItem('hd_training_logs') ?? '[]') } catch { return [] }
}
function saveLogs(logs: LogEntry[]) {
  localStorage.setItem('hd_training_logs', JSON.stringify(logs.slice(0, 365)))
}
function calcTotals(logs: LogEntry[]): TrainingTotals {
  const totalSessions = logs.length
  const totalDrills = logs.reduce((s, l) => s + l.drillsCompleted, 0)
  const totalMinutes = logs.reduce((s, l) => s + l.totalMinutes, 0)
  // Streak: consecutive days ending today
  let streak = 0, bestStreak = 0, cur = 0
  const dateSet = new Set(logs.map(l => l.date))
  const d = new Date(); d.setHours(12)
  for (let i = 0; i < 365; i++) {
    const ds = toDateString(d)
    if (dateSet.has(ds)) { cur++; if (i === 0 || streak > 0) streak = cur }
    else { bestStreak = Math.max(bestStreak, cur); cur = 0; if (i === 0) streak = 0 }
    bestStreak = Math.max(bestStreak, cur)
    d.setDate(d.getDate() - 1)
  }
  return { totalSessions, totalDrills, totalMinutes, currentStreak: streak, bestStreak }
}
function getLoggedDates(): Set<string> {
  return new Set(loadLogs().map(l => l.date))
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function TrainingPage() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (typeof window === 'undefined') return 'plan'
    const tab = new URLSearchParams(window.location.search).get('tab') as TabType
    return tab && VISIBLE_TABS.includes(tab) ? tab : 'plan'
  })
  const [weekOffset, setWeekOffset]     = useState(0)
  const [selectedDate, setSelectedDate] = useState(todayString())
  const [plan, setPlan]                 = useState<DailyPlan>({ date: todayString(), drills: [] })
  const [loggedDates, setLoggedDates]   = useState<Set<string>>(new Set())
  const [totals, setTotals]             = useState<TrainingTotals>({ totalSessions: 0, totalDrills: 0, totalMinutes: 0, currentStreak: 0, bestStreak: 0 })
  const [logs, setLogs]                 = useState<LogEntry[]>([])

  // Add drill modal
  const [addOpen, setAddOpen]           = useState(false)
  const [filterCat, setFilterCat]       = useState<DrillCategory | 'All'>('All')
  const [drillDetail, setDrillDetail]   = useState<Drill | null>(null)
  const [customName, setCustomName]     = useState('')
  const [customDuration, setCustomDuration] = useState('')
  const [repeatDays, setRepeatDays]     = useState('')

  // Buddies
  const [buddies, setBuddies]           = useState<BuddyProfile[]>([])
  const [inviteCode, setInviteCode]     = useState('')
  const [buddyModalOpen, setBuddyModalOpen] = useState(false)
  const [addCode, setAddCode]           = useState('')
  const [addLoading, setAddLoading]     = useState(false)
  const [addError, setAddError]         = useState<string | null>(null)
  const [addSuccess, setAddSuccess]     = useState(false)
  const [buddyLoading, setBuddyLoading]   = useState(false)
  const [bumped, setBumped]               = useState<Set<string>>(new Set())
  const [pendingRequests, setPendingRequests] = useState<BuddyRequest[]>([])
  const [myProfile, setMyProfile]         = useState<{ displayName: string; avatar?: string } | null>(null)
  const [acceptingId, setAcceptingId]     = useState<string | null>(null)
  const [rejectingId, setRejectingId]     = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [activePicker, setActivePicker]   = useState<string | null>(null)
  const [buddyNotice, setBuddyNotice]     = useState('')

  // Session mode
  const [sessionActive, setSessionActive]   = useState(false)
  const [sessionDrills, setSessionDrills]   = useState<Drill[]>([])
  const [sessionIdx, setSessionIdx]         = useState(0)
  const [timeLeft, setTimeLeft]             = useState(0)
  const [sessionPaused, setSessionPaused]   = useState(false)
  const [trainingDraft, setTrainingDraft]   = useState<TrainingSessionDraft | null>(null)
  const [sessionRecords, setSessionRecords] = useState<TrainingSessionRecord[]>([])
  const [sessionSummary, setSessionSummary] = useState<TrainingSessionRecord | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ─── Load data ─────────────────────────────────────────────────────────────
  const reload = useCallback(() => {
    const p = loadPlan(selectedDate)
    const lg = loadLogs()
    setPlan(p)
    setLoggedDates(getLoggedDates())
    setTotals(calcTotals(lg))
    setLogs(lg)
    if (user) setSessionRecords(listTrainingSessionRecords(user.uid))
  }, [selectedDate, user])

  // ─── Buddies load ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab !== 'buddies' || !user) return
    let alive = true
    async function loadBuddies() {
      setBuddyLoading(true)
      getOrCreateInviteCode(user!.uid).then(code => { if (alive) setInviteCode(code) }).catch(() => {})
      getSupabase().from('users').select('display_name, avatar').eq('id', user!.uid).single().then(({ data }: { data: { display_name: string | null; avatar: string | null } | null }) => {
        if (alive && data) setMyProfile({ displayName: data.display_name ?? '', avatar: data.avatar ?? undefined })
      }).catch(() => {})
      try {
        const { ids } = await getMyBuddyIdsWithDebug(user!.uid)
        const [profiles, sentToday] = await Promise.all([loadBuddyProfiles(ids), getSentCheersToday(user!.uid, ids)])
        if (!alive) return
        setBuddies(profiles)
        setBumped(sentToday)
      } catch { /* ignore */ }
      finally { if (alive) setBuddyLoading(false) }
    }
    loadBuddies()
    return () => { alive = false }
  }, [activeTab, user])

  // ─── Pending requests — real-time listener ────────────────────────────────
  useEffect(() => {
    if (activeTab !== 'buddies' || !user) return
    const supabase = getSupabase()

    async function fetchPending() {
      const { data } = await supabase
        .from('friendships').select('id, initiated_by, requested_at')
        .eq('received_by', user!.uid).eq('status', 'pending')
      if (!data) return
      const requests = await Promise.all(data.map(async (d: { id: string; initiated_by: string; requested_at: number | null }) => {
        let displayName = 'Player', avatar: string | undefined
        try {
          const { data: p } = await supabase.from('users').select('display_name, avatar').eq('id', d.initiated_by).single() as { data: { display_name: string | null; avatar: string | null } | null }
          if (p) { displayName = p.display_name ?? 'Player'; avatar = p.avatar ?? undefined }
        } catch { /* ignore */ }
        return { id: d.id, requestorUid: d.initiated_by, displayName, avatar, sentAt: d.requested_at ?? 0 } as BuddyRequest
      }))
      setPendingRequests(requests)
    }

    fetchPending()
    const channel = supabase.channel('friendships-pending')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `received_by=eq.${user.uid}` }, fetchPending)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [activeTab, user])

  // ─── Cloud hydration (once per session) ───────────────────────────────────
  useEffect(() => {
    if (!user) return
    hydrateFromCloud(user.uid).then(changed => { if (changed) reload() }).catch(() => {})
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Session timer ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (!sessionActive || sessionPaused || timeLeft <= 0) return
    timerRef.current = setInterval(() => setTimeLeft(t => Math.max(0, t - 1)), 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [sessionActive, sessionPaused, sessionIdx]) // eslint-disable-line react-hooks/exhaustive-deps

  function formatTime(secs: number): string {
    const m = Math.floor(secs / 60).toString().padStart(2, '0')
    const s = (secs % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  const openSessionFromDraft = useCallback((draft: TrainingSessionDraft, paused = false) => {
    const drills = draft.drills.map(plannedDrillToDrill).filter(Boolean) as Drill[]
    if (drills.length === 0) return
    const index = Math.min(Math.max(draft.currentIndex, 0), drills.length - 1)
    setTrainingDraft(draft)
    setSessionDrills(drills)
    setSessionIdx(index)
    setTimeLeft(drills[index].durationMinutes * 60)
    setSessionPaused(paused)
    setSessionActive(true)
  }, [])

  useEffect(() => {
    if (!user) return
    setSessionRecords(listTrainingSessionRecords(user.uid))
    const draft = getTrainingSessionDraft(user.uid)
    if (draft) {
      setTrainingDraft(draft)
    }
  }, [user])

  function resumeSession() {
    if (trainingDraft) openSessionFromDraft(trainingDraft, true)
  }

  function startSession() {
    const plannedDrills = plan.drills.filter(pd => !pd.completed && plannedDrillToDrill(pd))
    if (plannedDrills.length === 0) return
    const draft = createTrainingSessionDraft(selectedDate, plannedDrills)
    if (user) saveTrainingSessionDraft(user.uid, draft)
    openSessionFromDraft(draft, false)
  }

  function sessionAdvance(markDone: boolean) {
    const drill = sessionDrills[sessionIdx]
    const plannedDrill = trainingDraft?.drills[sessionIdx]
    if (!drill || !plannedDrill || !trainingDraft) return

    let nextDraft = markDone
      ? markTrainingDrillDone(trainingDraft, plannedDrill.drillId)
      : skipTrainingDrill(trainingDraft, plannedDrill.drillId)

    if (markDone) {
      const p = loadPlan(trainingDraft.date)
      const pd = p.drills.find(d => d.drillId === drill.id)
      if (pd && !pd.completed) togglePlannedDrill(trainingDraft.date, drill.id)
    }

    const next = sessionIdx + 1
    if (next < sessionDrills.length) {
      nextDraft = { ...nextDraft, currentIndex: next, updatedAt: Date.now() }
      if (user) saveTrainingSessionDraft(user.uid, nextDraft)
      setTrainingDraft(nextDraft)
      setSessionIdx(next)
      setTimeLeft(sessionDrills[next].durationMinutes * 60)
      setSessionPaused(false)
    } else {
      const summary = finishTrainingSession(nextDraft)
      if (user) {
        saveTrainingSessionRecord(user.uid, summary)
        clearTrainingSessionDraft(user.uid)
        setSessionRecords(listTrainingSessionRecords(user.uid))
      }
      setSessionSummary(summary)
      setTrainingDraft(null)
      setSessionActive(false)
      setSessionPaused(false)
      Promise.resolve().then(reload)
    }
  }

  // ─── Week dates ────────────────────────────────────────────────────────────
  const weekDates = useMemo(() => {
    const base = new Date(); base.setDate(base.getDate() + weekOffset * 7)
    return getWeekDates(base)
  }, [weekOffset])

  const weekLabel = useMemo(() => {
    const s = weekDates[0], e = weekDates[6]
    if (s.getMonth() === e.getMonth())
      return `${MONTH_LABELS[s.getMonth()]} ${s.getDate()}–${e.getDate()}`
    return `${MONTH_LABELS[s.getMonth()]} ${s.getDate()} – ${MONTH_LABELS[e.getMonth()]} ${e.getDate()}`
  }, [weekDates])

  useEffect(() => {
    Promise.resolve().then(reload)
  }, [reload])

  // ─── Handlers ──────────────────────────────────────────────────────────────
  function handleDaySelect(d: Date) {
    setSelectedDate(toDateString(d))
  }

  function calcSessionsThisWeek(lg: LogEntry[]): number {
    const now = new Date()
    const dow = (now.getDay() + 6) % 7
    const monday = new Date(now)
    monday.setDate(now.getDate() - dow)
    monday.setHours(0, 0, 0, 0)
    return lg.filter(l => new Date(l.date + 'T12:00') >= monday).length
  }

  function togglePlannedDrill(date: string, drillId: string) {
    const newPlan = toggleDrill(date, drillId)
    if (date === selectedDate) setPlan(newPlan)
    const lg = loadLogs()
    setLoggedDates(getLoggedDates())
    const t = calcTotals(lg)
    setTotals(t)
    setLogs(lg)
    if (user) {
      syncPlan(user.uid, newPlan).catch(() => {})
      if (newPlan.drills.length > 0 && newPlan.drills.every(d => d.completed)) {
        const entry = lg.find(l => l.date === selectedDate)
        if (entry) syncLog(user.uid, entry).catch(() => {})
        syncTrainingStats(user.uid, t.currentStreak, selectedDate, calcSessionsThisWeek(lg)).catch(() => {})
      }
    }
  }

  function handleToggle(drillId: string) {
    togglePlannedDrill(selectedDate, drillId)
  }

  function handleAdd(drill: Drill) {
    const newPlan = addDrill(selectedDate, drill.id)
    setPlan(newPlan)
    if (user) syncPlan(user.uid, newPlan).catch(() => {})
    const days = Math.min(Math.max(parseInt(repeatDays) || 0, 0), 30)
    const futurePlansToSync: DailyPlan[] = []
    for (let i = 1; i <= days; i++) {
      const d = new Date(selectedDate); d.setDate(d.getDate() + i)
      futurePlansToSync.push(addDrill(d.toISOString().slice(0, 10), drill.id))
    }
    if (user && futurePlansToSync.length > 0) {
      Promise.all(futurePlansToSync.map(fp => syncPlan(user.uid, fp))).catch(() => {})
    }
    setAddOpen(false)
    setDrillDetail(null)
    setRepeatDays('')
  }

  function handleAddCustom() {
    const name = customName.trim()
    const duration = parseInt(customDuration)
    if (!name || !duration || duration < 1) return
    const drillId = `custom_${Date.now()}`
    const pd: PlannedDrill = { drillId, customName: name, customDuration: duration, completed: false }
    const plan = loadPlan(selectedDate)
    plan.drills.push(pd)
    savePlan(plan)
    setPlan({ ...plan })
    if (user) syncPlan(user.uid, plan).catch(() => {})
    const days = Math.min(Math.max(parseInt(repeatDays) || 0, 0), 30)
    const futurePlansToSync: DailyPlan[] = []
    for (let i = 1; i <= days; i++) {
      const d = new Date(selectedDate); d.setDate(d.getDate() + i)
      const fp = loadPlan(d.toISOString().slice(0, 10))
      if (!fp.drills.some(x => x.drillId === drillId)) {
        fp.drills.push({ ...pd, completed: false })
        savePlan(fp)
        futurePlansToSync.push(fp)
      }
    }
    if (user && futurePlansToSync.length > 0) {
      Promise.all(futurePlansToSync.map(fp => syncPlan(user.uid, fp))).catch(() => {})
    }
    setCustomName('')
    setCustomDuration('')
    setRepeatDays('')
    setAddOpen(false)
  }

  function handleRemove(drillId: string) {
    const newPlan = removeDrill(selectedDate, drillId)
    setPlan(newPlan)
    if (user) syncPlan(user.uid, newPlan).catch(() => {})
  }

  // ─── Derived ───────────────────────────────────────────────────────────────
  const isToday = selectedDate === todayString()
  const isPast  = selectedDate < todayString()
  const completedCount = plan.drills.filter(d => d.completed).length
  const totalCount     = plan.drills.length
  const progressPct    = totalCount > 0 ? completedCount / totalCount : 0
  const planMinutes    = plan.drills.reduce((s, pd) => s + (getDrillById(pd.drillId)?.durationMinutes ?? pd.customDuration ?? 0), 0)
  const openDrills     = Math.max(totalCount - completedCount, 0)
  const sessionsThisWeek = calcSessionsThisWeek(logs)
  const hasPausedSession = !!trainingDraft && !sessionActive
  const pausedSessionDrill = trainingDraft ? plannedDrillToDrill(trainingDraft.drills[trainingDraft.currentIndex]) : null
  const availableDrills = useMemo(() => {
    const ids = new Set(plan.drills.map(d => d.drillId))
    return DRILL_LIBRARY
      .filter(d => !ids.has(d.id) && (filterCat === 'All' || d.category === filterCat))
      .sort((a, b) => {
        const order = { Beginner: 0, Intermediate: 1, Advanced: 2 }
        return order[a.difficulty] - order[b.difficulty] || a.name.localeCompare(b.name)
      })
  }, [plan, filterCat])

  // ─── Heatmap last 12 weeks ─────────────────────────────────────────────────
  const heatmapWeeks = useMemo(() => {
    const today = new Date()
    const dow = (today.getDay() + 6) % 7
    const start = new Date(today); start.setDate(today.getDate() - dow - 11 * 7)
    return Array.from({ length: 12 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const cell = new Date(start); cell.setDate(start.getDate() + w * 7 + d); return cell
      })
    )
  }, [])

  return (
    <div className="max-w-lg mx-auto flex flex-col" style={{ background: '#121212', minHeight: '100vh' }}>

      {/* ── Header ── */}
      <div className="px-4 pt-6 pb-3 flex items-end justify-between">
        <div>
          <p className="text-xs font-black tracking-widest mb-1" style={{ color: '#ff9159' }}>
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase()}
          </p>
          <h1 className="font-black text-white leading-none" style={{ fontSize: 28 }}>Training Arena</h1>
        </div>
        {activeTab === 'plan' && totals.currentStreak > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full" style={{ background: 'rgba(255,145,89,0.12)', border: '1px solid rgba(255,145,89,0.2)' }}>
            <FlameIcon size={14} />
            <span className="font-black" style={{ fontSize: 14, color: '#ff9159' }}>{totals.currentStreak}</span>
          </div>
        )}
      </div>

      {/* ── Tab Bar ── */}
      <div className="flex border-b" style={{ borderColor: '#222' }}>
        {VISIBLE_TABS.map(tab => {
          const active = activeTab === tab
          const Icon = tab === 'plan' ? CalendarIcon : tab === 'history' ? ClockIcon : PeopleIcon
          return (
            <button key={tab} onClick={() => setActiveTab(tab)}
              aria-pressed={active}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-black tracking-widest border-b-2 -mb-px transition-colors"
              style={{ color: active ? '#ff9159' : 'var(--hd-muted)', borderColor: active ? '#ff9159' : 'transparent' }}>
              <Icon active={active} />
              {tab === 'plan' ? 'PLAN' : tab === 'history' ? 'HISTORY' : 'CREW'}
            </button>
          )
        })}
      </div>

      {/* ════════ PLAN TAB ════════ */}
      {activeTab === 'plan' && (
        <div className="no-scrollbar flex-1 flex flex-col overflow-auto">
          {/* Week navigator */}
          <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid #1e1e1e' }}>
            <button onClick={() => setWeekOffset(w => w - 1)} aria-label="Previous week" className="p-2" style={{ color: 'var(--hd-muted)' }}>
              <ChevronLeft />
            </button>
            <span className="font-black text-white text-base">{weekLabel}</span>
            <button onClick={() => setWeekOffset(w => Math.min(w + 1, 4))} aria-label="Next week" className="p-2" style={{ color: weekOffset >= 4 ? 'var(--hd-subtle)' : 'var(--hd-muted)' }} disabled={weekOffset >= 4}>
              <ChevronRight />
            </button>
          </div>

          {/* Day selector */}
          <div className="grid grid-cols-7 px-2 py-3" style={{ borderBottom: '1px solid #1a1a1a' }}>
            {weekDates.map((d, i) => {
              const ds = toDateString(d)
              const isSel = ds === selectedDate
              const isT   = ds === todayString()
              const logged = loggedDates.has(ds)
              return (
                <button key={ds} onClick={() => handleDaySelect(d)} aria-pressed={isSel} aria-label={`Select ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}`} className="flex flex-col items-center gap-1.5 py-1">
                  <span className="text-[10px] font-black tracking-widest" style={{ color: isSel ? '#ff9159' : 'var(--hd-muted)' }}>
                    {DAY_LABELS[i]}
                  </span>
                  <div className="w-9 h-9 rounded-full flex items-center justify-center"
                    style={{
                      background: isSel ? 'linear-gradient(135deg,#ff9159,#ff6b35)' : 'transparent',
                      border: isT && !isSel ? '1.5px solid rgba(255,145,89,0.5)' : 'none',
                      boxShadow: isSel ? '0 0 12px rgba(255,145,89,0.45)' : 'none',
                    }}>
                    <span className="text-sm font-black" style={{ color: isSel ? '#fff' : isT ? '#ff9159' : 'var(--hd-muted)' }}>
                      {d.getDate()}
                    </span>
                  </div>
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: logged ? '#4caf50' : 'transparent', boxShadow: logged ? '0 0 4px #4caf50' : 'none' }} />
                </button>
              )
            })}
          </div>

          {/* Scrollable content */}
          <div className="no-scrollbar flex-1 overflow-auto px-4 pb-32 space-y-3 pt-3">

            {/* Training command center */}
            <div className="rounded-3xl p-4" style={{ background: 'linear-gradient(135deg, rgba(255,145,89,0.15), rgba(96,165,250,0.08))', border: '1px solid rgba(255,145,89,0.18)' }}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-black tracking-widest" style={{ color: '#ff9159' }}>TODAY&apos;S WORK</p>
                  <p className="font-black text-white mt-2" style={{ fontSize: 24, lineHeight: 1.08 }}>
                    {totalCount === 0
                      ? 'Pick a focus and start.'
                      : completedCount === totalCount
                        ? 'Session complete.'
                        : `${openDrills} drill${openDrills === 1 ? '' : 's'} left.`}
                  </p>
                  <p className="mt-2 text-sm" style={{ color: 'var(--hd-muted)', lineHeight: 1.5 }}>
                    {totalCount === 0
                      ? 'Build a short plan, run a shooting session, or log the work you already did.'
                      : `${completedCount}/${totalCount} complete · ${planMinutes} planned minutes`}
                  </p>
                </div>
                <div className="w-16 h-16 rounded-3xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,145,89,0.12)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.2)' }}>
                  <TrainingIcon size={32} strokeWidth={2} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-4">
                {[
                  { label: 'Week', value: sessionsThisWeek },
                  { label: 'Streak', value: totals.currentStreak },
                  { label: 'Minutes', value: totals.totalMinutes },
                ].map(item => (
                  <div key={item.label} className="rounded-2xl px-3 py-2 text-center" style={{ background: 'rgba(18,18,18,0.52)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <p className="font-black text-white leading-none" style={{ fontSize: 22 }}>{item.value}</p>
                    <p className="font-black tracking-widest mt-1" style={{ fontSize: 9, color: 'var(--hd-subtle)' }}>{item.label.toUpperCase()}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4">
                {hasPausedSession ? (
                  <button onClick={resumeSession}
                    aria-label="Resume training session"
                    className="py-3 rounded-2xl font-black text-sm text-black flex items-center justify-center gap-2 active:opacity-80"
                    style={{ background: 'linear-gradient(135deg,#ff9159,#ff6020)', boxShadow: '0 4px 20px rgba(255,145,89,0.28)' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                    RESUME
                  </button>
                ) : isToday && totalCount > 0 && completedCount < totalCount ? (
                  <button onClick={startSession}
                    aria-label="Start today's training session"
                    className="py-3 rounded-2xl font-black text-sm text-black flex items-center justify-center gap-2 active:opacity-80"
                    style={{ background: 'linear-gradient(135deg,#ff9159,#ff6020)', boxShadow: '0 4px 20px rgba(255,145,89,0.28)' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                    START
                  </button>
                ) : (
                  <button onClick={() => setAddOpen(true)}
                    aria-label="Build today's training plan"
                    className="py-3 rounded-2xl font-black text-sm text-black active:opacity-80"
                    style={{ background: 'linear-gradient(135deg,#ff9159,#ff6020)' }}>
                    BUILD PLAN
                  </button>
                )}
                <Link href="/dashboard/shot-tracker"
                  className="py-3 rounded-2xl font-black text-sm text-center active:opacity-80"
                  style={{ color: '#ff9159', background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.22)' }}>
                  SHOT TRACKER
                </Link>
              </div>
            </div>

            <div className="rounded-2xl p-4" style={{ background: '#181818', border: '1px solid rgba(96,165,250,0.22)' }}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black tracking-widest" style={{ color: '#60a5fa' }}>VISION TRAINING</p>
                  <p className="text-sm font-black text-white mt-1">{SHOOTING_VISION_TRAINING_MODULE.title}</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--hd-muted)' }}>
                    {SHOOTING_VISION_TRAINING_MODULE.description}
                  </p>
                </div>
                <span
                  className="text-[10px] font-black tracking-widest px-2.5 py-1 rounded-full flex-shrink-0"
                  style={{
                    color: '#ff9159',
                    background: 'rgba(255,145,89,0.1)',
                    border: '1px solid rgba(255,145,89,0.25)',
                  }}
                >
                  CALIBRATE
                </span>
              </div>
              <Link
                href={SHOOTING_VISION_TRAINING_MODULE.setupRoute}
                className="mt-3 flex items-center justify-center rounded-2xl py-3 text-sm font-black active:opacity-80"
                style={{
                  background: 'rgba(255,145,89,0.1)',
                  color: '#ff9159',
                  border: '1px solid rgba(255,145,89,0.22)',
                }}
              >
                CALIBRATE & START
              </Link>
            </div>

            {hasPausedSession && trainingDraft && (
              <div className="rounded-2xl p-4 flex items-center justify-between gap-3" style={{ background: '#181818', border: '1px solid rgba(255,145,89,0.24)' }}>
                <div className="min-w-0">
                  <p className="text-xs font-black tracking-widest" style={{ color: '#ff9159' }}>PAUSED SESSION</p>
                  <p className="text-sm font-bold text-white mt-1 truncate">
                    {pausedSessionDrill?.name ?? 'Training in progress'}
                  </p>
                  <p className="text-xs mt-1" style={{ color: 'var(--hd-muted)' }}>
                    Drill {Math.min(trainingDraft.currentIndex + 1, trainingDraft.drills.length)} of {trainingDraft.drills.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resumeSession}
                  className="px-4 py-3 rounded-2xl font-black text-sm text-black flex-shrink-0 active:opacity-80"
                  style={{ background: 'linear-gradient(135deg,#ff9159,#ff6020)' }}
                >
                  RESUME
                </button>
              </div>
            )}

            {/* Training goals */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-black text-white tracking-wider">TRAINING FOCUS</p>
                <span className="text-[10px] font-black tracking-widest" style={{ color: 'var(--hd-subtle)' }}>PICK A LANE</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {TRAINING_GOALS.map(goal => (
                  <button key={goal.label}
                    type="button"
                    onClick={() => { setFilterCat(goal.category); setAddOpen(true) }}
                    className="text-left rounded-2xl p-3 active:opacity-80"
                    style={{ background: '#181818', border: '1px solid #242424' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ color: goal.color, background: `${goal.color}18`, border: `1px solid ${goal.color}33` }}>
                        <CategoryIcon category={goal.category} size={18} />
                      </span>
                      <span className="text-[10px] font-black" style={{ color: goal.color }}>ADD</span>
                    </div>
                    <p className="font-black text-white mt-3" style={{ fontSize: 14 }}>{goal.label}</p>
                    <p className="mt-0.5" style={{ fontSize: 11, color: 'var(--hd-muted)' }}>{goal.sub}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Section header */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-sm font-black text-white tracking-wider">
                {isToday ? "TODAY'S PLAN" : `${DAY_LABELS[(new Date(selectedDate + 'T12:00').getDay() + 6) % 7].toUpperCase()}'S PLAN`}
              </span>
              {totalCount > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black px-2 py-0.5 rounded-full" style={{ background: '#1e1e1e', color: 'var(--hd-muted)' }}>{planMinutes} min</span>
                  <span className="text-xs font-black" style={{ color: progressPct === 1 ? '#4caf50' : 'var(--hd-muted)' }}>{completedCount}/{totalCount}</span>
                </div>
              )}
            </div>

            {/* Progress bar */}
            {totalCount > 0 && (
              <div className="h-2 rounded-full overflow-hidden" style={{ background: '#1e1e1e' }}>
                <div className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${progressPct * 100}%`, background: progressPct === 1 ? 'linear-gradient(90deg,#4caf50,#66bb6a)' : 'linear-gradient(90deg,#ff9159,#ff6b35)', boxShadow: progressPct > 0 ? `0 0 8px ${progressPct === 1 ? '#4caf5088' : '#ff915988'}` : 'none' }} />
              </div>
            )}

            {/* Empty state */}
            {totalCount === 0 && (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <DumbbellIcon />
                <p className="font-bold text-lg" style={{ color: 'var(--hd-muted)' }}>No training plan yet</p>
                <p className="text-sm" style={{ color: 'var(--hd-subtle)' }}>
                  {isPast ? 'No drills were logged for this day.' : 'Choose a focus above or build a custom plan.'}
                </p>
              </div>
            )}

            {/* Drill cards */}
            {plan.drills.map(pd => {
              const drill = getDrillById(pd.drillId)
              const isCustom = !drill && !!pd.customName
              if (!drill && !isCustom) return null
              const drillName = drill?.name ?? pd.customName ?? ''
              const drillDuration = drill?.durationMinutes ?? pd.customDuration ?? 0
              const meta = drill ? CATEGORY_META[drill.category] : { color: 'var(--hd-muted)' }
              return (
                <div key={pd.drillId} className="flex items-center gap-3 rounded-2xl p-3"
                  style={{
                    background: pd.completed ? '#141414' : '#1c1c1c',
                    border: `1px solid ${pd.completed ? '#1f1f1f' : '#262626'}`,
                    opacity: pd.completed ? 0.65 : 1,
                    boxShadow: pd.completed ? 'none' : `0 2px 12px rgba(0,0,0,0.4)`,
                  }}>
                  {/* Category icon */}
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                    style={{ background: `${meta.color}22`, border: `1px solid ${meta.color}44`, color: meta.color }}>
                    <CategoryIcon category={drill?.category} size={22} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black" style={{ fontSize: 15, color: pd.completed ? 'var(--hd-muted)' : '#fff', textDecorationLine: pd.completed ? 'line-through' : 'none', textDecorationColor: 'var(--hd-muted)' }}>
                      {drillName}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      {drill ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full"
                          style={{ color: DIFFICULTY_COLOR[drill.difficulty], background: `${DIFFICULTY_COLOR[drill.difficulty]}18` }}>
                          {drill.difficulty.toUpperCase()}
                        </span>
                      ) : (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full" style={{ color: 'var(--hd-muted)', background: '#1e1e1e' }}>CUSTOM</span>
                      )}
                      <span className="text-[11px]" style={{ color: 'var(--hd-muted)' }}>⏱ {drillDuration} min</span>
                    </div>
                  </div>
                  {!isPast && (
                    <button onClick={() => handleRemove(pd.drillId)} aria-label={`Remove ${drillName}`} className="p-1.5 flex-shrink-0" style={{ color: 'var(--hd-subtle)' }}>
                      <TrashIcon />
                    </button>
                  )}
                  {!isPast ? (
                    <button onClick={() => handleToggle(pd.drillId)}
                      aria-label={`${pd.completed ? 'Mark incomplete' : 'Mark complete'}: ${drillName}`}
                      aria-pressed={pd.completed}
                      className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all"
                      style={{ border: `2px solid ${pd.completed ? '#4caf50' : 'rgba(255,255,255,0.12)'}`, background: pd.completed ? '#4caf50' : 'transparent', boxShadow: pd.completed ? '0 0 10px #4caf5066' : 'none' }}>
                      {pd.completed && <span className="text-white font-black" style={{ fontSize: 13 }}>✓</span>}
                    </button>
                  ) : (
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ border: `2px solid ${pd.completed ? '#4caf50' : '#2a2a2a'}`, background: pd.completed ? '#4caf50' : 'transparent', boxShadow: pd.completed ? '0 0 10px #4caf5066' : 'none' }}>
                      {pd.completed && <span className="text-white font-black" style={{ fontSize: 13 }}>✓</span>}
                    </div>
                  )}
                </div>
              )
            })}

            {/* Complete banner */}
            {completedCount === totalCount && totalCount > 0 && (
              <div className="rounded-2xl p-4 text-center" style={{ background: 'linear-gradient(135deg,rgba(76,175,80,0.15),rgba(76,175,80,0.05))', border: '1px solid rgba(76,175,80,0.35)', boxShadow: '0 0 24px rgba(76,175,80,0.12)' }}>
                <span className="inline-flex" style={{ color: '#ffd700' }}><TrophyIcon size={38} strokeWidth={2} /></span>
                <p className="font-black text-white mt-1" style={{ fontSize: 17 }}>Session Complete!</p>
                <p className="mt-1 text-sm" style={{ color: '#4caf50' }}>{totalCount} drills · {planMinutes} min</p>
              </div>
            )}

          </div>
        </div>
      )}

      {/* ════════ HISTORY TAB ════════ */}
      {activeTab === 'history' && (
        <div className="no-scrollbar flex-1 overflow-auto px-4 pb-32 pt-4 space-y-4">

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'SESSIONS', value: totals.totalSessions, color: '#ff9159', glow: 'rgba(255,145,89,0.2)' },
              { label: 'DRILLS',   value: totals.totalDrills,   color: '#00eefc', glow: 'rgba(0,238,252,0.15)' },
              { label: 'MINUTES',  value: totals.totalMinutes,  color: '#ab47bc', glow: 'rgba(171,71,188,0.2)' },
            ].map(s => (
              <div key={s.label} className="rounded-2xl p-4 text-center" style={{ background: '#181818', border: `1px solid ${s.glow}`, boxShadow: `inset 0 0 20px ${s.glow}` }}>
                <p className="font-black leading-none" style={{ fontSize: 32, color: s.color }}>{s.value}</p>
                <p className="text-[10px] font-black tracking-widest mt-2" style={{ color: 'var(--hd-muted)' }}>{s.label}</p>
              </div>
            ))}
          </div>

          {/* Streak cards */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl p-4 text-center" style={{ background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.2)', boxShadow: '0 0 20px rgba(255,145,89,0.08)' }}>
              <span className="inline-flex" style={{ color: '#ff9159' }}><FlameIcon size={30} strokeWidth={2} /></span>
              <p className="font-black leading-none mt-1" style={{ fontSize: 40, color: '#ff9159' }}>{totals.currentStreak}</p>
              <p className="text-[10px] font-black tracking-widest mt-2" style={{ color: '#ff9159', opacity: 0.7 }}>CURRENT STREAK</p>
            </div>
            <div className="rounded-2xl p-4 text-center" style={{ background: 'rgba(255,215,0,0.05)', border: '1px solid rgba(255,215,0,0.15)' }}>
              <span className="inline-flex" style={{ color: '#ffd700' }}><TrophyIcon size={30} strokeWidth={2} /></span>
              <p className="font-black leading-none mt-1" style={{ fontSize: 40, color: '#ffd700' }}>{totals.bestStreak}</p>
              <p className="text-[10px] font-black tracking-widest mt-2" style={{ color: 'var(--hd-muted)' }}>BEST STREAK</p>
            </div>
          </div>

          {/* Activity heatmap (12 weeks) */}
          <p className="text-sm font-black text-white tracking-wide">Activity Heatmap</p>
          <div className="overflow-x-auto">
            <div className="flex gap-1 min-w-0">
              {heatmapWeeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-1">
                  <p className="text-[9px] text-center h-3" style={{ color: 'var(--hd-muted)' }}>
                    {week[0].getDate() <= 7 ? MONTH_LABELS[week[0].getMonth()] : ''}
                  </p>
                  {week.map((day, di) => {
                    const ds = toDateString(day)
                    const done = loggedDates.has(ds)
                    return (
                      <div key={di} className="w-4 h-4 rounded-sm"
                        style={{ background: done ? '#ff9159' : '#1e1e1e', opacity: done ? 1 : 0.5 }} />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Recent log */}
          <p className="text-sm font-black text-white tracking-wide">Recent Sessions</p>
          {sessionRecords.length > 0 && (
            <div className="space-y-2">
              {sessionRecords.slice(0, 30).map(record => (
                <div key={record.id} className="flex items-center justify-between px-4 py-3 rounded-xl" style={{ background: '#1a1a1a', border: '1px solid rgba(255,145,89,0.18)' }}>
                  <div>
                    <p className="text-sm font-bold text-white">{new Date(record.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                    <p className="text-sm mt-0.5" style={{ color: 'var(--hd-muted)' }}>
                      {record.drillsCompleted}/{record.drillsTotal} drills · {record.durationMinutes} min
                      {record.skippedCount > 0 ? ` · ${record.skippedCount} skipped` : ''}
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'rgba(255,145,89,0.14)' }}>
                    <span className="text-xs font-black" style={{ color: '#ff9159' }}>S</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {sessionRecords.length === 0 && logs.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm" style={{ color: 'var(--hd-muted)' }}>No sessions logged yet.</p>
            </div>
          ) : logs.length > 0 && (
            <div className="space-y-2">
              {logs.slice(0, 30).map((l, i) => (
                <div key={i} className="flex items-center justify-between px-4 py-3 rounded-xl" style={{ background: '#1a1a1a', border: '1px solid #222' }}>
                  <div>
                    <p className="text-sm font-bold text-white">{new Date(l.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                    <p className="text-sm mt-0.5" style={{ color: 'var(--hd-muted)' }}>{l.drillsCompleted} drills · {l.totalMinutes} min</p>
                  </div>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'rgba(76,175,80,0.15)' }}>
                    <span className="text-xs font-black" style={{ color: '#4caf50' }}>✓</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ════════ CREW TAB ════════ */}
      {activeTab === 'buddies' && (
        <div className="no-scrollbar flex-1 overflow-auto px-4 pb-32 pt-4">
          {/* Header row */}
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-black uppercase tracking-widest text-white">TRAINING CREW</span>
            <button onClick={() => setBuddyModalOpen(true)}
              aria-label="Add crew member"
              className="w-9 h-9 flex items-center justify-center rounded-full transition-opacity hover:opacity-70"
              style={{ background: 'rgba(255,145,89,0.12)', border: '1px solid rgba(255,145,89,0.3)' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>
              </svg>
            </button>
          </div>
          {buddyNotice && (
            <button
              type="button"
              onClick={() => setBuddyNotice('')}
              className="w-full text-left text-xs font-semibold px-3 py-2 rounded-xl mb-4"
              style={{ color: '#ff9159', background: 'rgba(255,145,89,0.1)', border: '1px solid rgba(255,145,89,0.24)' }}
            >
              {buddyNotice}
            </button>
          )}

          {buddyLoading && (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
            </div>
          )}

          {/* ── Pending requests ── */}
          {!buddyLoading && pendingRequests.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: '#ff9159' }}>
                PENDING REQUESTS · {pendingRequests.length}
              </p>
              <div className="space-y-2">
                {pendingRequests.map(req => (
                  <div key={req.id} className="flex items-center gap-3 p-3 rounded-2xl"
                    style={{ background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.25)' }}>
                    <div className="relative w-10 h-10 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center"
                      style={{ background: '#2a2a2a' }}>
                      {req.avatar
                        ? <Image src={req.avatar} alt="" fill sizes="40px" style={{ objectFit: 'cover' }} />
                        : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-white text-sm truncate">{req.displayName.toUpperCase()}</p>
                      <p className="text-xs" style={{ color: 'var(--hd-muted)' }}>Wants to join your crew</p>
                    </div>
                    {/* Accept */}
                    <button
                      aria-label={`Accept crew request from ${req.displayName}`}
                      disabled={acceptingId === req.id || rejectingId === req.id}
                      onClick={async () => {
                        if (!user) return
                        setAcceptingId(req.id)
                        try {
                          await acceptBuddyRequest(user.uid, req.id)
                          const newProfiles = await loadBuddyProfiles([req.requestorUid])
                          setBuddies(prev => [...prev, ...newProfiles])
                          setPendingRequests(prev => prev.filter(r => r.id !== req.id))
                        } catch { /* ignore */ }
                        finally { setAcceptingId(null) }
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-black text-sm transition-opacity"
                      style={{ background: '#4caf50', color: '#fff', opacity: acceptingId === req.id ? 0.5 : 1 }}>
                      {acceptingId === req.id
                        ? <div className="w-3.5 h-3.5 border-2 rounded-full animate-spin" style={{ borderColor: '#fff', borderTopColor: 'transparent' }} />
                        : '✓'}
                    </button>
                    {/* Reject */}
                    <button
                      aria-label={`Reject crew request from ${req.displayName}`}
                      disabled={acceptingId === req.id || rejectingId === req.id}
                      onClick={async () => {
                        if (!user) return
                        setRejectingId(req.id)
                        try {
                          await rejectBuddyRequest(user.uid, req.id)
                          setPendingRequests(prev => prev.filter(r => r.id !== req.id))
                        } catch { /* ignore */ }
                        finally { setRejectingId(null) }
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-black text-sm transition-opacity"
                      style={{ background: '#2a2a2a', color: 'var(--hd-muted)', opacity: rejectingId === req.id ? 0.5 : 1 }}>
                      {rejectingId === req.id
                        ? <div className="w-3.5 h-3.5 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--hd-muted)', borderTopColor: 'transparent' }} />
                        : <CloseIcon size={14} strokeWidth={2.5} />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!buddyLoading && buddies.length === 0 && pendingRequests.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
              <span style={{ color: '#ff9159' }}><PeopleIcon active /></span>
              <p className="font-black text-white">No crew yet</p>
              <p className="text-sm px-6" style={{ color: 'var(--hd-muted)' }}>Share your invite code with teammates or friends to train together and see each other&apos;s streaks.</p>
              <button onClick={() => setBuddyModalOpen(true)}
                className="mt-2 px-6 py-3 rounded-2xl font-black text-sm"
                style={{ background: 'rgba(255,145,89,0.12)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.3)' }}>
                Add to Crew
              </button>

            </div>
          )}

{!buddyLoading && buddies.map(buddy => {
            const trainedToday = buddy.lastTrainedDate === todayString()
            const sentCheers = CHEER_TYPES.filter(ct => bumped.has(`${buddy.uid}_${ct.type}`))
            const allSent = sentCheers.length === CHEER_TYPES.length
            const pickerOpen = activePicker === buddy.uid

            async function handleCheer(type: CheerType) {
              if (!user || bumped.has(`${buddy.uid}_${type}`)) return
              setBumped(prev => new Set([...prev, `${buddy.uid}_${type}`]))
              await sendBump(user.uid, buddy.uid, type, myProfile?.displayName).catch(() => {})
            }

            return (
              <div key={buddy.uid} style={{ borderBottom: '1px solid #1a1a1a' }}>
                <div className="flex items-center gap-3 py-4">
                  {/* Avatar */}
                  <div className="relative w-12 h-12 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center"
                    style={{ background: '#2a2a2a' }}>
                    {buddy.avatar
                      ? <Image src={buddy.avatar} alt="" fill sizes="48px" style={{ objectFit: 'cover' }} />
                      : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    }
                  </div>

                  {/* Name + status */}
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-white text-sm">{buddy.displayName.toUpperCase()}</p>
                    <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                      {trainedToday
                        ? <span className="text-xs font-bold" style={{ color: '#4caf50' }}>✓ Done today</span>
                        : <span className="text-xs" style={{ color: 'var(--hd-muted)' }}>Not trained today</span>
                      }
                      {buddy.sessionsThisWeek > 0 && (
                        <span className="text-xs" style={{ color: 'var(--hd-muted)' }}>· {buddy.sessionsThisWeek}x this week</span>
                      )}
                    </div>
                  </div>

                  {/* Streak */}
                  <div className="flex flex-col items-center flex-shrink-0 min-w-[36px]">
                    <span className="inline-flex items-center gap-1" style={{ color: '#ff9159' }}><FlameIcon size={13} strokeWidth={2} /> <span className="font-black text-white text-sm">{buddy.streak}</span></span>
                    <span className="text-[11px]" style={{ color: 'var(--hd-muted)' }}>streak</span>
                  </div>

                  {/* Cheer trigger */}
                  <button
                    onClick={() => setActivePicker(pickerOpen ? null : buddy.uid)}
                    aria-label={`${pickerOpen ? 'Close cheers for' : 'Cheer'} ${buddy.displayName}`}
                    aria-expanded={pickerOpen}
                    className="flex flex-col items-center flex-shrink-0"
                    style={{ minWidth: 40, opacity: allSent ? 0.5 : 1 }}>
                    <span className="inline-flex items-center justify-center gap-0.5" style={{ color: '#ff9159' }}>
                      {sentCheers.length > 0 ? sentCheers.map(ct => <CheerIcon key={ct.type} type={ct.type} size={14} />) : <CheerIcon size={20} />}
                    </span>
                    <span className="font-black" style={{ fontSize: 9, color: pickerOpen ? '#ff9159' : 'var(--hd-muted)', marginTop: 2, letterSpacing: '0.05em' }}>
                      {pickerOpen ? 'CLOSE' : 'CHEER'}
                    </span>
                  </button>
                </div>

                {/* Cheer picker */}
                {pickerOpen && (
                  <div className="grid grid-cols-4 gap-2 pb-4 px-1">
                    {CHEER_TYPES.map(ct => {
                      const sent = bumped.has(`${buddy.uid}_${ct.type}`)
                      return (
                        <button key={ct.type}
                          onClick={() => handleCheer(ct.type)}
                          disabled={sent}
                          aria-label={`Send ${ct.label} cheer to ${buddy.displayName}`}
                          className="flex flex-col items-center gap-1 py-3 rounded-2xl"
                          style={{ background: sent ? '#161616' : '#222', opacity: sent ? 0.45 : 1 }}>
                          <span style={{ color: '#ff9159' }}><CheerIcon type={ct.type} size={24} /></span>
                          <span className="font-black tracking-wider" style={{ fontSize: 9, color: '#777' }}>{ct.label.toUpperCase()}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* ═══ Add Drill Modal ═══ */}
      {addOpen && !drillDetail && (
        <BottomSheet
          ariaLabel="Add drill"
          onClose={() => { setAddOpen(false); setRepeatDays('') }}
          showHandle={false}
          contentClassName="flex flex-col"
          contentStyle={{ background: '#141414', height: '85vh' }}
        >
            {/* Header */}
            <div className="flex-shrink-0 flex items-center justify-between px-5 pt-5 pb-3">
              <p className="text-white font-black text-xl">Add Drill</p>
              <button onClick={() => { setAddOpen(false); setRepeatDays('') }}
                aria-label="Close add drill"
                className="w-8 h-8 flex items-center justify-center rounded-full" style={{ background: '#222', color: 'var(--hd-muted)' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Quick Add */}
            <div className="flex-shrink-0 px-5 pb-3">
              <div className="flex gap-2">
                <input
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  placeholder="Custom drill name..."
                  className="flex-1 px-3 py-2.5 rounded-xl text-white text-sm font-semibold focus:outline-none"
                  style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }}
                />
                <input
                  value={customDuration}
                  onChange={e => setCustomDuration(e.target.value.replace(/\D/g, ''))}
                  placeholder="min"
                  className="w-14 px-2 py-2.5 rounded-xl text-white text-sm font-black text-center focus:outline-none"
                  style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }}
                  inputMode="numeric"
                />
                <button
                  onClick={handleAddCustom}
                  disabled={!customName.trim() || !customDuration}
                  className="px-4 py-2.5 rounded-xl font-black text-sm"
                  style={{ background: customName.trim() && customDuration ? 'linear-gradient(135deg,#ff9159,#ff6b35)' : '#222', color: customName.trim() && customDuration ? '#000' : 'var(--hd-muted)' }}>
                  Add
                </button>
              </div>
            </div>

            {/* Repeat row — applies to both custom and library */}
            <div className="flex-shrink-0 mx-5 mb-3 px-4 py-3 rounded-2xl flex items-center gap-3"
              style={{ background: repeatDays ? 'rgba(255,145,89,0.07)' : '#1a1a1a', border: `1px solid ${repeatDays ? 'rgba(255,145,89,0.25)' : '#222'}` }}>
              <span style={{ color: repeatDays ? '#ff9159' : 'var(--hd-muted)' }}><RotateIcon size={15} strokeWidth={2.2} /></span>
              <span className="text-xs font-black tracking-widest flex-1" style={{ color: 'var(--hd-muted)' }}>REPEAT NEXT</span>
              <input
                value={repeatDays}
                onChange={e => { const v = e.target.value.replace(/\D/g, ''); setRepeatDays(v === '' ? '' : String(Math.min(parseInt(v), 30))) }}
                placeholder="0"
                className="w-12 px-2 py-1.5 rounded-lg text-white text-sm font-black text-center focus:outline-none"
                style={{ background: '#0e0e0e', border: `1px solid ${repeatDays ? '#ff9159' : '#2a2a2a'}` }}
                inputMode="numeric"
              />
              <span className="text-xs font-black tracking-widest" style={{ color: repeatDays ? '#ff9159' : 'var(--hd-muted)' }}>
                {repeatDays ? `+${repeatDays} DAYS` : 'DAYS'}
              </span>
            </div>

            {/* Library header + category dropdown */}
            <div className="flex-shrink-0 px-5 pb-2 flex items-center justify-between">
              <p className="text-xs font-black tracking-widest" style={{ color: 'var(--hd-muted)' }}>DRILL LIBRARY</p>
              <select
                value={filterCat}
                onChange={e => setFilterCat(e.target.value as DrillCategory | 'All')}
                className="text-xs font-black rounded-xl px-3 py-1.5 focus:outline-none appearance-none"
                style={{ background: '#1e1e1e', color: '#ff9159', border: '1px solid rgba(255,145,89,0.25)', cursor: 'pointer' }}>
                <option value="All">All</option>
                <option value="Shooting">Shooting</option>
                <option value="Dribbling">Dribbling</option>
                <option value="Defense">Defense</option>
                <option value="Conditioning">Conditioning</option>
                <option value="Footwork">Footwork</option>
              </select>
            </div>

            {/* Drill list */}
            <div className="no-scrollbar flex-1 overflow-y-auto pb-8">
              {availableDrills.map((drill, i) => {
                const meta = CATEGORY_META[drill.category]
                return (
                  <div key={drill.id} className="flex items-center gap-3 px-5 py-3"
                    style={{ borderTop: i > 0 ? '1px solid #1e1e1e' : 'none' }}>
                    {/* Category icon */}
                    <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                      style={{ background: `${meta.color}1a`, color: meta.color }}>
                      <CategoryIcon category={drill.category} size={22} />
                    </div>
                    {/* Info — tap to open detail */}
                    <button className="flex-1 min-w-0 text-left py-0.5" onClick={() => setDrillDetail(drill)}>
                      <p className="font-black text-sm text-white">{drill.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] font-black px-2 py-0.5 rounded border"
                          style={{ color: DIFFICULTY_COLOR[drill.difficulty], borderColor: `${DIFFICULTY_COLOR[drill.difficulty]}66` }}>
                          {drill.difficulty.toUpperCase()}
                        </span>
                        <span className="text-[11px]" style={{ color: 'var(--hd-muted)' }}>⏱ {drill.durationMinutes} min</span>
                      </div>
                      <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--hd-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {drill.description}
                      </p>
                    </button>
                    {/* Add button */}
                    <button onClick={() => handleAdd(drill)} className="flex-shrink-0 ml-1 p-1" style={{ color: '#ff9159' }}>
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                        <circle cx="12" cy="12" r="10"/>
                        <line x1="12" y1="8" x2="12" y2="16"/>
                        <line x1="8" y1="12" x2="16" y2="12"/>
                      </svg>
                    </button>
                  </div>
                )
              })}
              {availableDrills.length === 0 && (
                <p className="text-center py-10 text-sm" style={{ color: 'var(--hd-muted)' }}>All drills in this category are already added.</p>
              )}
            </div>
        </BottomSheet>
      )}

      {/* ═══ Crew Modal ═══ */}
      {buddyModalOpen && (
        <BottomSheet
          ariaLabel="Training crew"
          onClose={() => setBuddyModalOpen(false)}
          contentClassName="pb-10"
          contentStyle={{ background: '#111', maxHeight: '90vh', overflowY: 'auto' }}
        >
            <div className="px-5 pt-3 space-y-5">
              {/* Title row */}
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-black text-white">Training Crew</h2>
                <button onClick={() => setBuddyModalOpen(false)}
                  aria-label="Close training crew"
                  className="w-8 h-8 flex items-center justify-center rounded-full" style={{ background: '#222', color: 'var(--hd-muted)' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>

              {/* YOUR INVITE CODE */}
              <div>
                <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>YOUR INVITE CODE</p>
                <div className="rounded-2xl px-6 py-5 text-center" style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}>
                  <p className="font-black tracking-[0.25em]" style={{ fontSize: 32, color: '#ff9159', letterSpacing: '0.2em' }}>
                    {inviteCode || '······'}
                  </p>
                  <p className="text-sm mt-2" style={{ color: 'var(--hd-muted)' }}>Share this with friends so they can add you</p>
                </div>
              </div>

              {/* ADD A BUDDY */}
              <div>
                <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>ADD TO CREW</p>
                <div className="flex gap-2">
                  <input
                    value={addCode}
                    onChange={e => { setAddCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '')); setAddError(null); setAddSuccess(false) }}
                    maxLength={9}
                    placeholder="Enter invite code"
                    className="flex-1 px-4 py-3 rounded-2xl text-white font-semibold focus:outline-none tracking-widest"
                    style={{ background: '#1a1a1a', border: `1px solid ${addError ? 'rgba(239,68,68,0.5)' : '#2a2a2a'}`, fontSize: 16 }}
                  />
                  <button
                    disabled={addCode.length < 9 || addLoading}
                    aria-label="Send crew request"
                    onClick={async () => {
                      if (!user || addCode.length < 9) return
                      setAddLoading(true); setAddError(null); setAddSuccess(false)
                      try {
                        if (addCode === inviteCode) { setAddError("That's your own code!"); return }
                        const found = await findUserByInviteCode(addCode)
                        if (!found) { setAddError('Code not found. Check and try again.'); return }
                        if (buddies.some(b => b.uid === found.uid)) { setAddError('Already connected!'); return }
                        await sendBuddyRequest(user.uid, myProfile?.displayName ?? '', myProfile?.avatar, found.uid)
                        setAddCode('')
                        setAddSuccess(true)
                        setTimeout(() => setAddSuccess(false), 3000)
                      } catch { setAddError('Something went wrong. Try again.') }
                      finally { setAddLoading(false) }
                    }}
                    className="px-5 py-3 rounded-2xl font-black text-black transition-opacity"
                    style={{ background: addCode.length === 9 ? 'linear-gradient(135deg,#ff9159,#ff6b35)' : '#2a2a2a', color: addCode.length === 9 ? '#000' : 'var(--hd-muted)', minWidth: 72 }}>
                    {addLoading ? (
                      <div className="w-4 h-4 border-2 rounded-full animate-spin mx-auto" style={{ borderColor: '#000', borderTopColor: 'transparent' }} />
                    ) : 'Send'}
                  </button>
                </div>
                {addError && <p className="text-xs mt-2" style={{ color: '#ef4444' }}>{addError}</p>}
                {addSuccess && <p className="text-xs mt-2" style={{ color: '#4caf50' }}>Request sent! They&apos;ll see it when they open Crew.</p>}
              </div>

              {/* CONNECTED */}
              {buddies.length > 0 && (
                <div>
                  <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>CONNECTED</p>
                  <div className="rounded-2xl overflow-hidden" style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}>
                    {buddies.map((buddy, i) => (
                      <div key={buddy.uid} className="flex items-center gap-3 px-4 py-3"
                        style={{ borderTop: i > 0 ? '1px solid #222' : 'none' }}>
                        <div className="relative w-10 h-10 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center" style={{ background: '#2a2a2a' }}>
                          {buddy.avatar
                            ? <Image src={buddy.avatar} alt="" fill sizes="40px" style={{ objectFit: 'cover' }} />
                            : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                          }
                        </div>
                        <span className="flex-1 font-black text-white text-sm">{buddy.displayName.toUpperCase()}</span>
                        {confirmRemove === buddy.uid ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs" style={{ color: 'var(--hd-muted)' }}>Remove?</span>
                            <button onClick={async () => {
                              if (!user) return
                              await removeBuddy(user.uid, buddy.uid).catch(() => {})
                              setBuddies(prev => prev.filter(b => b.uid !== buddy.uid))
                              setConfirmRemove(null)
                            }} className="text-xs font-black px-2 py-1 rounded-lg" style={{ background: '#ef4444', color: '#fff' }}>
                              Remove
                            </button>
                            <button onClick={() => setConfirmRemove(null)} className="text-xs font-black px-2 py-1 rounded-lg" style={{ background: '#2a2a2a', color: 'var(--hd-muted)' }}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => setConfirmRemove(buddy.uid)} aria-label={`Remove ${buddy.displayName}`} style={{ color: 'var(--hd-muted)' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                              <circle cx="9" cy="7" r="4"/>
                              <line x1="22" y1="11" x2="16" y2="11"/>
                            </svg>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
        </BottomSheet>
      )}

      {/* ═══ Session Mode ═══ */}
      {sessionActive && sessionDrills[sessionIdx] && (() => {
        const drill = sessionDrills[sessionIdx]
        const meta  = CATEGORY_META[drill.category]
        const timesUp = timeLeft === 0
        return (
          <div className="fixed inset-0 z-[100] flex flex-col max-w-lg mx-auto" style={{ background: '#0a0a0a' }}>
            {/* Top bar */}
            <div className="flex-shrink-0 flex items-center justify-between px-6 pt-14 pb-4">
              <span className="font-black text-white text-base">{sessionIdx + 1} / {sessionDrills.length}</span>
              <button onClick={() => { setSessionActive(false); setSessionPaused(true) }}
                aria-label="Save and exit training session"
                className="px-4 py-2 rounded-full text-sm font-bold"
                style={{ background: '#1e1e1e', color: 'var(--hd-muted)' }}>
                Save & Exit
              </button>
            </div>

            {/* Progress dots */}
            <div className="flex-shrink-0 flex items-center justify-center gap-2 pb-6">
              {sessionDrills.map((_, i) => (
                <div key={i} style={{
                  width: i === sessionIdx ? 24 : 8, height: 8, borderRadius: 4,
                  background: i < sessionIdx ? '#4caf50' : i === sessionIdx ? '#ff9159' : '#2a2a2a',
                  transition: 'all 0.3s',
                }} />
              ))}
            </div>

            {/* Scrollable content */}
            <div className="no-scrollbar flex-1 overflow-auto px-6 space-y-6 pb-4">
              {/* Icon + category + name + badge */}
              <div className="flex flex-col items-center text-center gap-2">
                <div className="w-20 h-20 rounded-3xl flex items-center justify-center"
                  style={{ background: `${meta.color}1a`, color: meta.color }}>
                  <CategoryIcon category={drill.category} size={42} />
                </div>
                <p className="text-xs font-black tracking-widest" style={{ color: 'var(--hd-muted)' }}>
                  {drill.category.toUpperCase()}
                </p>
                <p className="text-2xl font-black text-white">{drill.name}</p>
                <span className="text-xs font-black px-3 py-1 rounded border"
                  style={{ color: DIFFICULTY_COLOR[drill.difficulty], borderColor: DIFFICULTY_COLOR[drill.difficulty] }}>
                  {drill.difficulty.toUpperCase()}
                </span>
              </div>

              {/* Timer */}
              <div className="text-center">
                <p className="font-black" style={{ fontSize: 72, letterSpacing: '-0.02em', lineHeight: 1, color: timesUp ? '#ff9159' : '#fff' }}>
                  {timesUp ? "00:00" : formatTime(timeLeft)}
                </p>
                <p className="text-sm mt-1" style={{ color: 'var(--hd-muted)' }}>
                  {timesUp ? "Time's up!" : sessionPaused ? 'Paused' : 'Remaining'}
                </p>
              </div>

              {/* Description */}
              <p className="text-sm leading-relaxed text-center" style={{ color: 'var(--hd-muted)' }}>{drill.description}</p>

              {/* Coach's tip */}
              {drill.tips && (
                <div className="px-4 py-3 rounded-2xl flex items-start gap-2"
                  style={{ background: 'rgba(255,145,89,0.07)', border: '1px solid rgba(255,145,89,0.15)' }}>
                  <span style={{ color: '#ff9159', flexShrink: 0 }}><LightbulbIcon size={14} strokeWidth={2} /></span>
                  <p className="text-sm" style={{ color: '#aaa' }}>{drill.tips}</p>
                </div>
              )}
            </div>

            {/* Bottom controls */}
            <div className="flex-shrink-0 flex items-center gap-3 px-6 pb-10 pt-4">
              <button onClick={() => sessionAdvance(false)}
                className="flex-1 py-4 rounded-full font-black text-sm"
                style={{ background: '#1e1e1e', color: '#777' }}>
                Skip
              </button>
              <button onClick={() => setSessionPaused(p => !p)}
                aria-label={sessionPaused ? 'Resume timer' : 'Pause timer'}
                aria-pressed={sessionPaused}
                className="w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: '#222' }}>
                {sessionPaused
                  ? <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                  : <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></svg>
                }
              </button>
              <button onClick={() => sessionAdvance(true)}
                className="flex-1 py-4 rounded-full font-black text-sm text-black flex items-center justify-center gap-2"
                style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)' }}>
                Done ✓
              </button>
            </div>
          </div>
        )
      })()}

      {sessionSummary && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center max-w-lg mx-auto px-6" style={{ background: 'rgba(0,0,0,0.72)' }}>
          <div className="w-full rounded-3xl p-6 text-center" style={{ background: '#161616', border: '1px solid rgba(255,145,89,0.24)', boxShadow: '0 18px 60px rgba(0,0,0,0.45)' }}>
            <span className="inline-flex" style={{ color: '#ffd700' }}><TrophyIcon size={42} strokeWidth={2} /></span>
            <p className="font-black text-white mt-3" style={{ fontSize: 24 }}>Training Complete</p>
            <p className="text-sm mt-2" style={{ color: 'var(--hd-muted)' }}>
              {sessionSummary.drillsCompleted}/{sessionSummary.drillsTotal} drills · {sessionSummary.durationMinutes} min
              {sessionSummary.skippedCount > 0 ? ` · ${sessionSummary.skippedCount} skipped` : ''}
            </p>
            <button
              type="button"
              onClick={() => setSessionSummary(null)}
              className="w-full mt-5 py-4 rounded-2xl font-black text-sm text-black active:opacity-80"
              style={{ background: 'linear-gradient(135deg,#ff9159,#ff6020)' }}
            >
              DONE
            </button>
          </div>
        </div>
      )}

      {/* ═══ Drill Detail Modal ═══ */}
      {drillDetail && (
        <div className="fixed inset-0 z-50 flex flex-col max-w-lg mx-auto" style={{ background: '#111' }}>
          {/* Close */}
          <div className="flex justify-end px-5 pt-12 pb-2 flex-shrink-0">
            <button onClick={() => setDrillDetail(null)}
              aria-label="Close drill details"
              className="w-9 h-9 flex items-center justify-center rounded-full" style={{ background: '#222', color: 'var(--hd-muted)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          {/* Scrollable content */}
          <div className="no-scrollbar flex-1 overflow-auto px-6 pb-4 space-y-6">
            {/* Icon + category + name + badges */}
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-20 h-20 rounded-3xl flex items-center justify-center"
                style={{ background: `${CATEGORY_META[drillDetail.category].color}1a`, color: CATEGORY_META[drillDetail.category].color }}>
                <CategoryIcon category={drillDetail.category} size={42} />
              </div>
              <p className="text-xs font-black tracking-widest mt-1" style={{ color: 'var(--hd-muted)' }}>
                {drillDetail.category.toUpperCase()}
              </p>
              <p className="text-2xl font-black text-white leading-tight">{drillDetail.name}</p>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black px-3 py-1 rounded-lg border"
                  style={{ color: DIFFICULTY_COLOR[drillDetail.difficulty], borderColor: `${DIFFICULTY_COLOR[drillDetail.difficulty]}77` }}>
                  {drillDetail.difficulty.toUpperCase()}
                </span>
                <span className="text-xs px-3 py-1 rounded-lg border flex items-center gap-1"
                  style={{ color: '#777', borderColor: 'var(--hd-subtle)' }}>
                  ⏱ {drillDetail.durationMinutes} min
                </span>
              </div>
            </div>

            {/* How it works */}
            <div>
              <p className="text-sm font-black text-white tracking-wide mb-2">HOW IT WORKS</p>
              <p className="text-sm leading-relaxed" style={{ color: '#aaa' }}>{drillDetail.description}</p>
            </div>

            {/* Coach's Tip */}
            {drillDetail.tips && (
              <div className="px-4 py-4 rounded-2xl" style={{ background: 'rgba(255,145,89,0.07)', border: '1px solid rgba(255,145,89,0.18)' }}>
                <div className="flex items-center gap-2 mb-1.5">
                  <span style={{ color: '#ff9159' }}><LightbulbIcon size={15} strokeWidth={2} /></span>
                  <p className="text-sm font-black" style={{ color: '#ff9159' }}>Coach&apos;s Tip</p>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: '#ccc' }}>{drillDetail.tips}</p>
              </div>
            )}
          </div>

          {/* Add to Plan */}
          <div className="flex-shrink-0 px-6 pb-10 pt-3 space-y-2">
            {repeatDays ? (
              <div className="flex items-center justify-between px-4 py-2 rounded-xl"
                style={{ background: 'rgba(255,145,89,0.07)', border: '1px solid rgba(255,145,89,0.2)' }}>
                <div className="flex items-center gap-2">
                  <span style={{ color: '#ff9159' }}><RotateIcon size={13} strokeWidth={2.2} /></span>
                  <span className="text-xs font-black tracking-widest" style={{ color: '#ff9159' }}>
                    REPEATS +{repeatDays} DAYS
                  </span>
                </div>
                <button onClick={() => setRepeatDays('')}
                  className="text-xs font-black px-2 py-0.5 rounded-lg"
                  style={{ color: 'var(--hd-muted)', background: '#1e1e1e' }}>
                  Clear
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between px-4 py-2 rounded-xl"
                style={{ background: '#1a1a1a', border: '1px solid #222' }}>
                <div className="flex items-center gap-2">
                  <span style={{ color: 'var(--hd-muted)' }}><RotateIcon size={13} strokeWidth={2.2} /></span>
                  <span className="text-xs font-black tracking-widest" style={{ color: 'var(--hd-muted)' }}>NO REPEAT SET</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={repeatDays}
                    onChange={e => { const v = e.target.value.replace(/\D/g, ''); setRepeatDays(v === '' ? '' : String(Math.min(parseInt(v), 30))) }}
                    placeholder="0"
                    className="w-10 px-1.5 py-0.5 rounded-lg text-white text-xs font-black text-center focus:outline-none"
                    style={{ background: '#0e0e0e', border: '1px solid #2a2a2a' }}
                    inputMode="numeric"
                  />
                  <span className="text-xs" style={{ color: 'var(--hd-muted)' }}>days</span>
                </div>
              </div>
            )}
            <button onClick={() => handleAdd(drillDetail)}
              className="w-full py-4 rounded-2xl font-black text-black text-lg flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="12" cy="12" r="10"/>
                <line x1="12" y1="8" x2="12" y2="16"/>
                <line x1="8" y1="12" x2="16" y2="12"/>
              </svg>
              Add to Plan
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Icons ────────────────────────────────────────────────────────────────────
function CalendarIcon({ active }: { active: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )
}
function ClockIcon({ active }: { active: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round">
      <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
  )
}
function PeopleIcon({ active }: { active: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}
function ChevronLeft() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="15 18 9 12 15 6" /></svg>
}
function ChevronRight() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="9 18 15 12 9 6" /></svg>
}
function DumbbellIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--hd-subtle)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" />
      <line x1="8" y1="5" x2="5" y2="8" /><line x1="19" y1="16" x2="16" y2="19" />
      <path d="M4 8l4-4 3 3-4 4z" /><path d="M13 17l4-4 3 3-4 4z" />
    </svg>
  )
}
function TrashIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4h6v2" /></svg>
}
