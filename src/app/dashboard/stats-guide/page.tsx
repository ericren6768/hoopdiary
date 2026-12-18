'use client'

import { useRouter } from 'next/navigation'

const ABBREV_STATS = [
  { abbr: 'STL',  name: 'Steal',              desc: 'Intercept or take the ball away from an opponent. Aim for 1+ per game.' },
  { abbr: 'BLK',  name: 'Block',              desc: "Deflect an opponent's shot attempt. Rim protectors average 1–2 per game." },
  { abbr: 'AST',  name: 'Assist',             desc: "A pass that directly leads to a teammate's made basket. Elite playmakers hit 7+ per game." },
  { abbr: 'TO',   name: 'Turnover',           desc: 'Losing possession via bad pass, travel, or violation. Keep this number low!' },
  { abbr: 'ORB',  name: 'Offensive Rebound',  desc: 'Grabbing a missed shot on your offensive end. Creates second-chance scoring opportunities.' },
  { abbr: 'DRB',  name: 'Defensive Rebound',  desc: "Securing a miss on your defensive end. Ends the opponent's possession." },
]

const ADVANCED_STATS = [
  { abbr: 'FG%',    name: 'Field Goal %',         desc: 'All field goals made ÷ attempted. 45%+ is solid, 50%+ is excellent.' },
  { abbr: '3PT%',   name: 'Three-Point %',         desc: 'Three-pointers made ÷ attempted. NBA average is ~36%; 40%+ is elite.' },
  { abbr: 'FT%',    name: 'Free Throw %',          desc: 'Free throws made ÷ attempted. 75%+ is good; 90%+ is elite.' },
  { abbr: 'AST/TO', name: 'Assist/Turnover Ratio', desc: 'Assists ÷ Turnovers. A ratio above 2:1 shows solid ball control.' },
  { abbr: 'PTS',    name: 'Points',                desc: 'Total points scored: 2PT makes × 2 + 3PT makes × 3 + FT makes × 1.' },
  { abbr: 'eFG%',   name: 'Effective FG%',         desc: '(FGM + 0.5 × 3PM) ÷ FGA. Weights three-pointers for their extra value.' },
]

const SHOOTING_ZONES = [
  { abbr: '2PT',  name: 'Two-Point Shot',   desc: 'Any field goal attempt inside the three-point arc, including layups and mid-range.' },
  { abbr: '3PT',  name: 'Three-Point Shot', desc: 'Any field goal attempt from behind the three-point line. Worth 3 points when made.' },
  { abbr: 'FT',   name: 'Free Throw',       desc: 'Uncontested shot from the free-throw line awarded after a foul. Worth 1 point.' },
]

export default function StatsGuidePage() {
  const router = useRouter()

  return (
    <div className="max-w-lg mx-auto px-4 pt-6 pb-12 space-y-5" style={{ minHeight: '100vh', background: '#121212' }}>

      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-black text-white">Basketball Stats Guide</h1>
        <button onClick={() => router.back()} aria-label="Close" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: '#888' }}>
          <CloseIcon />
        </button>
      </div>

      {/* Stat Abbreviations */}
      <GuideSection icon={<ClipboardIcon />} title="Stat Abbreviations">
        {ABBREV_STATS.map((s, i) => (
          <StatRow key={s.abbr} abbr={s.abbr} name={s.name} desc={s.desc} divider={i > 0} />
        ))}
      </GuideSection>

      {/* Advanced Stats */}
      <GuideSection icon={<TrendIcon />} title="Advanced Stats">
        {ADVANCED_STATS.map((s, i) => (
          <StatRow key={s.abbr} abbr={s.abbr} name={s.name} desc={s.desc} divider={i > 0} />
        ))}
      </GuideSection>

      {/* Shot Types */}
      <GuideSection icon={<BasketballIcon />} title="Shot Types">
        {SHOOTING_ZONES.map((s, i) => (
          <StatRow key={s.abbr} abbr={s.abbr} name={s.name} desc={s.desc} divider={i > 0} />
        ))}
      </GuideSection>
    </div>
  )
}

function GuideSection({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: '#1a1a1a', border: '1px solid #222' }}>
      {/* Section header */}
      <div className="flex items-center gap-3 px-4 py-4" style={{ borderBottom: '1px solid #222' }}>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,145,89,0.2)' }}>
          {icon}
        </div>
        <span className="text-base font-black text-white">{title}</span>
      </div>
      {children}
    </div>
  )
}

function StatRow({ abbr, name, desc, divider }: { abbr: string; name: string; desc: string; divider?: boolean }) {
  return (
    <div className="flex items-start gap-4 px-4 py-4" style={{ borderTop: divider ? '1px solid #1e1e1e' : 'none' }}>
      {/* Badge */}
      <div className="flex-shrink-0 px-2 py-1 rounded-lg min-w-[44px] flex items-center justify-center"
        style={{ background: 'rgba(255,145,89,0.18)', border: '1px solid rgba(255,145,89,0.3)' }}>
        <span className="text-xs font-black" style={{ color: '#ff9159' }}>{abbr}</span>
      </div>
      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-white">{name}</p>
        <p className="text-xs leading-relaxed mt-1" style={{ color: 'var(--hd-subtle)' }}>{desc}</p>
      </div>
    </div>
  )
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}
function ClipboardIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2" strokeLinecap="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>
}
function TrendIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2" strokeLinecap="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
}
function BasketballIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07"/><path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07"/><line x1="2" y1="12" x2="22" y2="12"/></svg>
}
