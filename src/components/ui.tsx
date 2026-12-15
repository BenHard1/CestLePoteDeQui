import { useEffect, useState } from 'react'
import type { Category, Profile } from '../lib/types'

export function Avatar({ p, size = 36 }: { p?: Profile; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.55 }} title={p?.display_name}>
      {p?.emoji ?? '❔'}
    </span>
  )
}

export function CategoryChip({ c }: { c?: Category }) {
  if (!c) return null
  return (
    <span className="chip" style={{ background: c.color + '33', color: c.color, borderColor: c.color + '66' }}>
      {c.emoji} {c.name}
    </span>
  )
}

function remaining(to: string) {
  const ms = new Date(to).getTime() - Date.now()
  if (ms <= 0) return 'clôture imminente'
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}

export function Countdown({ to }: { to: string }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 30_000)
    return () => window.clearInterval(t)
  }, [])
  return <span>⏳ {remaining(to)}</span>
}

export function ScorePicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="score-picker">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          className={n === value ? 'on' : ''}
          style={{ ['--heat' as string]: String(n / 10) }}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

export function formatScore(n: number | null | undefined) {
  if (n === null || n === undefined) return '0'
  return (Math.round(n * 10) / 10).toLocaleString('fr-FR')
}

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return "à l'instant"
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}
