import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Avatar, ScorePicker } from '../components/ui'
import { useStore } from '../lib/store'
import { errorMessage, supabase } from '../lib/supabase'
import type { Action } from '../lib/types'

const EXAMPLES: Record<number, string> = {
  1: 'Un petit gros mot',
  3: 'Un rage-quit discret',
  5: 'Insulte la mère du jeu',
  7: 'Lance sa manette',
  10: "Explose l'écran",
}

export function NewActionPage() {
  const { members, me, categories, refresh } = useStore()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [target, setTarget] = useState(params.get('target') ?? '')
  const [category, setCategory] = useState('')
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [score, setScore] = useState(5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const others = members.filter((m) => m.id !== me?.id)
  const hint = EXAMPLES[score] ?? EXAMPLES[Object.keys(EXAMPLES).map(Number).filter((k) => k <= score).pop() ?? 1]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!target) return setError('Choisis qui a fait le coup')
    if (!category) return setError('Choisis une catégorie')
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.rpc('create_action', {
      p_target: target,
      p_category: category,
      p_title: title,
      p_details: details,
      p_score: score,
    })
    setBusy(false)
    if (error) return setError(errorMessage(error))
    await refresh()
    nav(`/action/${(data as Action).id}`, { replace: true })
  }

  return (
    <div className="page">
      <header className="page-head"><h1>Balancer un pote</h1></header>
      <form className="form" onSubmit={submit}>
        <span className="label">Qui ?</span>
        {others.length === 0 && <p className="muted">Invite d'abord tes potes avec le code du groupe.</p>}
        <div className="pick-grid">
          {others.map((m) => (
            <button type="button" key={m.id} className={`pick ${target === m.id ? 'on' : ''}`} onClick={() => setTarget(m.id)}>
              <Avatar p={m} size={40} />
              <span>{m.display_name}</span>
            </button>
          ))}
        </div>

        <span className="label">Catégorie</span>
        <div className="pick-grid">
          {categories.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`pick ${category === c.id ? 'on' : ''}`}
              style={category === c.id ? { borderColor: c.color, background: c.color + '33' } : undefined}
              onClick={() => setCategory(c.id)}
            >
              <span className="big">{c.emoji}</span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>

        <label>Ce qu'il/elle a fait<input required maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A explosé son écran après une défaite" /></label>
        <label>Détails (facultatif)<textarea maxLength={1000} rows={3} value={details} onChange={(e) => setDetails(e.target.value)} /></label>

        <span className="label">Ta note : {score}/10 <span className="muted small">({hint})</span></span>
        <ScorePicker value={score} onChange={setScore} />
        <p className="muted small">Ta note compte dans la moyenne et reste cachée jusqu'au verdict.</p>

        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? '…' : 'Soumettre au vote'}</button>
      </form>
    </div>
  )
}
