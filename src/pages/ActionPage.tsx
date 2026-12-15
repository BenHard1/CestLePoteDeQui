import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AudioRecorder } from '../components/AudioRecorder'
import type { Recording } from '../components/AudioRecorder'
import { Avatar, CategoryChip, Countdown, ScorePicker, formatScore, timeAgo } from '../components/ui'
import { useStore } from '../lib/store'
import { errorMessage, supabase } from '../lib/supabase'
import type { Action, Vote } from '../lib/types'

export function ActionPage() {
  const { id = '' } = useParams()
  const { actions, me, members, memberById, categoryById, defenses, refresh } = useStore()
  const a = actions.find((x) => x.id === id)
  const defense = defenses[id]
  const [votes, setVotes] = useState<Vote[]>([])
  const [voted, setVoted] = useState<Set<string>>(new Set())
  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [v, p] = await Promise.all([
      supabase.from('votes').select('*').eq('action_id', id),
      supabase.rpc('voted_members', { p_action: id }),
    ])
    setVotes(v.data ?? [])
    setVoted(new Set(((p.data ?? []) as { voter_id: string }[]).map((x) => x.voter_id)))
  }, [id])

  useEffect(() => {
    load()
  }, [load, a?.votes_cast, a?.status])

  useEffect(() => {
    if (!defense?.audio_path) return
    supabase.storage
      .from('defenses')
      .createSignedUrl(defense.audio_path, 3600)
      .then(({ data }) => setAudioUrl(data?.signedUrl ?? null))
  }, [defense?.audio_path])

  if (!a || !me) {
    return (
      <div className="page">
        <p className="empty">Action introuvable.</p>
        <Link className="btn ghost" to="/">Retour</Link>
      </div>
    )
  }

  const target = memberById(a.target_id)
  const author = memberById(a.author_id)
  const isTarget = a.target_id === me.id
  const isOpen = a.status === 'open'
  const myVote = votes.find((v) => v.voter_id === me.id)
  const eligible = members.filter((m) => m.id !== a.target_id)

  return (
    <div className="page">
      <Link to="/" className="back">← Retour</Link>
      <div className="card hero">
        <div className="row space">
          <CategoryChip c={categoryById(a.category_id)} />
          {isOpen ? <span className="muted small"><Countdown to={a.closes_at} /></span> : <span className="badge muted">Clos</span>}
        </div>
        <div className="row">
          <Avatar p={target} size={56} />
          <div className="grow">
            <div className="muted small">{target?.display_name} est accusé·e de…</div>
            <h2 className="title">{a.title}</h2>
          </div>
        </div>
        {a.details && <p className="details">{a.details}</p>}
        <div className="muted small">Balancé par {author?.display_name} · {timeAgo(a.created_at)}</div>
      </div>

      {!isOpen && <Verdict a={a} votes={votes} />}

      <section>
        <h3>🛡️ Défense</h3>
        {defense ? (
          <div className="card">
            {defense.waived ? (
              <p>🙇 {target?.display_name} assume et ne se défend pas.</p>
            ) : (
              <>
                {defense.body && <p className="quote">« {defense.body} »</p>}
                {defense.audio_path && (audioUrl ? <audio controls src={audioUrl} /> : <p className="muted">Chargement du vocal…</p>)}
              </>
            )}
            <div className="muted small">{timeAgo(defense.created_at)}</div>
          </div>
        ) : isTarget && isOpen ? (
          <DefenseForm actionId={a.id} userId={me.id} onDone={refresh} />
        ) : (
          <p className="muted">{isOpen ? `${target?.display_name} n'a pas encore répondu.` : 'Pas de défense.'}</p>
        )}
      </section>

      {isOpen && (
        <section>
          <h3>🗳️ Votes ({voted.size}/{eligible.length})</h3>
          <div className="voters">
            {eligible.map((m) => (
              <span key={m.id} className={`voter ${voted.has(m.id) ? 'done' : ''}`}>
                <Avatar p={m} size={28} /> {m.display_name} {voted.has(m.id) ? '✓' : '…'}
              </span>
            ))}
          </div>
          <p className="muted small">
            Les votes restent cachés jusqu'au verdict. Le vote se clôt quand tout le monde a voté et que {target?.display_name} a répondu, ou au bout de 12 h.
          </p>
          {!isTarget && (
            <VoteForm
              actionId={a.id}
              current={myVote}
              defenseAfterVote={!!defense && !!myVote && !defense.waived}
              onDone={load}
            />
          )}
        </section>
      )}
    </div>
  )
}

function Verdict({ a, votes }: { a: Action; votes: Vote[] }) {
  const { memberById, categoryById } = useStore()
  const cat = categoryById(a.category_id)
  return (
    <section>
      <div className={`card verdict-box ${a.is_valid ? 'valid' : 'invalid'}`}>
        <div className="big">{a.is_valid ? '✅ Validée' : '❌ Rejetée'}</div>
        {a.is_valid && (
          <div className="score-big">+{formatScore(a.final_score)} <span className="small">pts {cat?.emoji} {cat?.name}</span></div>
        )}
        <div className="muted small">{a.valid_count} valide · {a.invalid_count} invalide{a.valid_count === a.invalid_count ? ' (égalité : valide l\'emporte)' : ''}</div>
      </div>
      <h3>Les votes</h3>
      <div className="list">
        {votes.map((v) => {
          const m = memberById(v.voter_id)
          return (
            <div className="row card slim" key={v.voter_id}>
              <Avatar p={m} size={28} />
              <span className="grow">
                {m?.display_name} {v.is_author && <span className="badge muted">auteur</span>} {v.revised && <span className="badge muted">a changé d'avis</span>}
              </span>
              {v.is_valid ? <strong>{v.score}/10</strong> : <span className="muted">invalide</span>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function VoteForm({ actionId, current, defenseAfterVote, onDone }: {
  actionId: string
  current?: Vote
  defenseAfterVote: boolean
  onDone: () => void
}) {
  const [valid, setValid] = useState<boolean | null>(current ? current.is_valid : null)
  const [score, setScore] = useState(current?.score ?? 5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (current) {
      setValid(current.is_valid)
      if (current.score) setScore(current.score)
    }
  }, [current])

  async function submit() {
    if (valid === null) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('cast_vote', { p_action: actionId, p_is_valid: valid, p_score: valid ? score : null })
    setBusy(false)
    if (error) return setError(errorMessage(error))
    setSaved(true)
    onDone()
  }

  return (
    <div className="card form">
      {current && defenseAfterVote && <p className="info">La défense est arrivée : tu peux revoir ton vote si tu veux.</p>}
      {current && (
        <p className="muted small">
          Ton vote : {current.is_valid ? `valide, ${current.score}/10` : 'invalide'}
          {current.is_author ? ' (ta note en tant qu\'auteur)' : ''}
        </p>
      )}
      <span className="label">L'action est-elle valide ?</span>
      <div className="row">
        <button type="button" className={`btn toggle ${valid === true ? 'on-valid' : ''}`} onClick={() => setValid(true)}>👍 Valide</button>
        <button type="button" className={`btn toggle ${valid === false ? 'on-invalid' : ''}`} onClick={() => setValid(false)}>👎 Invalide</button>
      </div>
      {valid && (
        <>
          <span className="label">Ta note : {score}/10</span>
          <ScorePicker value={score} onChange={setScore} />
        </>
      )}
      {error && <p className="error">{error}</p>}
      {saved && !busy && <p className="info">Vote enregistré ✓</p>}
      <button className="btn primary" disabled={busy || valid === null} onClick={submit}>
        {busy ? '…' : current ? 'Modifier mon vote' : 'Voter'}
      </button>
    </div>
  )
}

function DefenseForm({ actionId, userId, onDone }: { actionId: string; userId: string; onDone: () => void }) {
  const [body, setBody] = useState('')
  const [rec, setRec] = useState<Recording | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send(waived: boolean) {
    setBusy(true)
    setError(null)
    try {
      let path: string | null = null
      if (!waived && rec) {
        const ext = rec.mime.includes('mp4') ? 'm4a' : rec.mime.includes('ogg') ? 'ogg' : 'webm'
        path = `${userId}/${actionId}-${Date.now()}.${ext}`
        const { error } = await supabase.storage.from('defenses').upload(path, rec.blob, { contentType: rec.mime })
        if (error) throw error
      }
      const { error } = await supabase.rpc('submit_defense', {
        p_action: actionId,
        p_body: waived ? null : body,
        p_audio_path: path,
        p_audio_seconds: rec?.seconds ?? null,
        p_waived: waived,
      })
      if (error) throw error
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card form">
      <p className="muted small">Tu n'as droit qu'à une défense : texte, vocal, ou les deux. Les autres pourront revoir leur vote.</p>
      <textarea rows={3} maxLength={2000} placeholder="C'est pas ma faute, la manette a glissé…" value={body} onChange={(e) => setBody(e.target.value)} />
      <AudioRecorder onChange={setRec} />
      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={busy || (!body.trim() && !rec)} onClick={() => send(false)}>
        {busy ? '…' : 'Envoyer ma défense'}
      </button>
      <button className="btn ghost" disabled={busy} onClick={() => send(true)}>🙇 J'assume, pas de défense</button>
    </div>
  )
}
