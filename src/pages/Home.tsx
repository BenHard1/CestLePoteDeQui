import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ActionCard } from '../components/ActionCard'
import { useStore } from '../lib/store'
import { supabase } from '../lib/supabase'

export function HomePage() {
  const { actions, me, defenses } = useStore()
  const open = actions.filter((a) => a.status === 'open')
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set())

  const openKey = open.map((a) => a.id + a.votes_cast).join(',')
  useEffect(() => {
    if (!me || !openKey) return
    supabase
      .from('votes')
      .select('action_id')
      .eq('voter_id', me.id)
      .in('action_id', open.map((a) => a.id))
      .then(({ data }) => setMyVotes(new Set((data ?? []).map((v) => v.action_id))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, openKey])

  const badgeFor = (id: string, target: string) => {
    if (target === me?.id) {
      return defenses[id] ? { text: 'Défense envoyée', tone: 'muted' as const } : { text: '🛡️ Défends-toi !', tone: 'hot' as const }
    }
    return myVotes.has(id) ? { text: 'A voté ✓', tone: 'ok' as const } : { text: '🗳️ À toi de voter', tone: 'hot' as const }
  }

  const sorted = [...open].sort((a, b) => {
    const prio = (x: typeof a) => (badgeFor(x.id, x.target_id).tone === 'hot' ? 0 : 1)
    return prio(a) - prio(b) || a.closes_at.localeCompare(b.closes_at)
  })

  return (
    <div className="page">
      <header className="page-head">
        <h1>Votes en cours</h1>
      </header>
      {sorted.length === 0 && (
        <div className="empty">
          <p>Personne n'a rien fait de travers… pour l'instant.</p>
          <Link className="btn primary" to="/new">Balancer quelqu'un</Link>
        </div>
      )}
      <div className="list">
        {sorted.map((a) => (
          <ActionCard key={a.id} a={a} badge={badgeFor(a.id, a.target_id)} />
        ))}
      </div>
    </div>
  )
}
