import { useState } from 'react'
import { ActionCard } from '../components/ActionCard'
import { useStore } from '../lib/store'

export function HistoryPage() {
  const { actions, members } = useStore()
  const [who, setWho] = useState<string>('')
  const closed = actions
    .filter((a) => a.status === 'closed' && (!who || a.target_id === who))
    .sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? ''))
  return (
    <div className="page">
      <header className="page-head">
        <h1>Historique</h1>
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Tout le monde</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.emoji} {m.display_name}</option>
          ))}
        </select>
      </header>
      {closed.length === 0 && <p className="empty">Aucun verdict pour l'instant.</p>}
      <div className="list">
        {closed.map((a) => <ActionCard key={a.id} a={a} />)}
      </div>
    </div>
  )
}
