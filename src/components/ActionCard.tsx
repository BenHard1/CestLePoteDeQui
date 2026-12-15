import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import type { Action } from '../lib/types'
import { Avatar, CategoryChip, Countdown, formatScore, timeAgo } from './ui'

export function ActionCard({ a, badge }: { a: Action; badge?: { text: string; tone: 'hot' | 'ok' | 'muted' } }) {
  const { memberById, categoryById, members } = useStore()
  const target = memberById(a.target_id)
  const author = memberById(a.author_id)
  const expected = Math.max(1, members.length - 1)
  return (
    <Link to={`/action/${a.id}`} className="card action-card">
      <div className="row space">
        <CategoryChip c={categoryById(a.category_id)} />
        {badge && <span className={`badge ${badge.tone}`}>{badge.text}</span>}
      </div>
      <div className="row">
        <Avatar p={target} size={44} />
        <div className="grow">
          <div className="title">{a.title}</div>
          <div className="muted small">
            {target?.display_name ?? '?'} · par {author?.display_name ?? '?'} · {timeAgo(a.created_at)}
          </div>
        </div>
        {a.status === 'closed' && (
          <div className={`verdict ${a.is_valid ? 'valid' : 'invalid'}`}>
            {a.is_valid ? `+${formatScore(a.final_score)}` : '✗'}
          </div>
        )}
      </div>
      {a.status === 'open' && (
        <div className="row space muted small">
          <span>🗳️ {a.votes_cast}/{expected} votes</span>
          <Countdown to={a.closes_at} />
        </div>
      )}
    </Link>
  )
}
