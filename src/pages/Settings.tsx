import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CategoryChip } from '../components/ui'
import { currentSubscription, disablePush, enablePush, isIos, isStandalone, pushSupported } from '../lib/push'
import { useStore } from '../lib/store'
import { errorMessage, supabase } from '../lib/supabase'
import { EMOJIS } from './Join'

const COLORS = ['#ef4444', '#f59e0b', '#8b5cf6', '#64748b', '#10b981', '#3b82f6', '#ec4899', '#14b8a6', '#eab308', '#f97316']

export function SettingsPage() {
  const { me, categories, refresh, refreshProfile, members } = useStore()
  return (
    <div className="page">
      <header className="page-head"><h1>Réglages</h1></header>
      <NotificationsCard />
      {me && <ProfileCard key={me.id} name={me.display_name} emoji={me.emoji} onSaved={refreshProfile} />}
      <CategoriesCard categories={categories} onAdded={refresh} />
      <section>
        <h3>👥 Le groupe ({members.length})</h3>
        <div className="voters">
          {members.map((m) => <span className="voter" key={m.id}>{m.emoji} {m.display_name}</span>)}
        </div>
      </section>
      <section className="row">
        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
        <Link className="btn ghost" to="/setup">Installation (admin)</Link>
      </section>
    </div>
  )
}

function NotificationsCard() {
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    currentSubscription().then((s) => setOn(!!s)).catch(() => setOn(false))
  }, [])

  const [testMsg, setTestMsg] = useState<string | null>(null)

  async function sendTest() {
    setError(null)
    setTestMsg(null)
    try {
      await enablePush() // réenregistre l'abonnement au cas où
      const { error } = await supabase.rpc('send_test_notification')
      if (error) throw error
      setTestMsg('Envoyée ! Elle doit arriver dans quelques secondes (tu peux fermer l\'app pour la voir).')
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  async function toggle() {
    setBusy(true)
    setError(null)
    try {
      if (on) {
        await disablePush()
        setOn(false)
      } else {
        await enablePush()
        setOn(true)
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card form">
      <h3>🔔 Notifications</h3>
      {isIos && !isStandalone && (
        <p className="info">
          Sur iPhone : touche <strong>Partager</strong> puis <strong>Sur l'écran d'accueil</strong>, et ouvre l'app depuis son icône pour activer les notifications.
        </p>
      )}
      {!pushSupported && !isIos && <p className="muted">Ce navigateur ne gère pas les notifications.</p>}
      <p className="muted small">Nouvelle accusation, défense, rappel 2 h avant la fin, verdict.</p>
      {error && <p className="error">{error}</p>}
      {testMsg && <p className="info">{testMsg}</p>}
      {on && (
        <button className="btn primary" disabled={busy} onClick={sendTest}>
          Envoyer une notif de test
        </button>
      )}
      <button className={`btn ${on ? 'ghost' : 'primary'}`} disabled={busy || on === null} onClick={toggle}>
        {busy ? '…' : on ? 'Désactiver sur ce téléphone' : 'Activer sur ce téléphone'}
      </button>
    </section>
  )
}

function ProfileCard({ name, emoji, onSaved }: { name: string; emoji: string; onSaved: () => void }) {
  const [n, setN] = useState(name)
  const [e, setE] = useState(emoji)
  const [msg, setMsg] = useState<string | null>(null)

  async function save(ev: FormEvent) {
    ev.preventDefault()
    const { data } = await supabase.auth.getUser()
    const { error } = await supabase.from('profiles').update({ display_name: n.trim(), emoji: e }).eq('id', data.user!.id)
    setMsg(error ? errorMessage(error) : 'Enregistré ✓')
    if (!error) onSaved()
  }

  return (
    <form className="card form" onSubmit={save}>
      <h3>🙂 Mon profil</h3>
      <label>Pseudo<input required maxLength={30} value={n} onChange={(x) => setN(x.target.value)} /></label>
      <div className="emoji-grid">
        {EMOJIS.map((x) => (
          <button type="button" key={x} className={x === e ? 'on' : ''} onClick={() => setE(x)}>{x}</button>
        ))}
      </div>
      {msg && <p className="info">{msg}</p>}
      <button className="btn primary">Enregistrer</button>
    </form>
  )
}

function CategoriesCard({ categories, onAdded }: { categories: ReturnType<typeof useStore>['categories']; onAdded: () => void }) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🏷️')
  const [color, setColor] = useState(COLORS[4])
  const [error, setError] = useState<string | null>(null)

  async function add(ev: FormEvent) {
    ev.preventDefault()
    setError(null)
    const { data } = await supabase.auth.getUser()
    const { error } = await supabase.from('categories').insert({
      name: name.trim(),
      emoji: emoji.trim() || '🏷️',
      color,
      position: 100 + categories.length,
      created_by: data.user!.id,
    })
    if (error) return setError(error.code === '23505' ? 'Cette catégorie existe déjà' : errorMessage(error))
    setName('')
    onAdded()
  }

  return (
    <form className="card form" onSubmit={add}>
      <h3>🏷️ Catégories</h3>
      <div className="row wrap">{categories.map((c) => <CategoryChip key={c.id} c={c} />)}</div>
      <span className="label">Ajouter une catégorie</span>
      <div className="row">
        <input className="emoji-input" value={emoji} maxLength={4} onChange={(e) => setEmoji(e.target.value)} />
        <input className="grow" required maxLength={30} placeholder="Mauvaise foi" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="row wrap">
        {COLORS.map((c) => (
          <button type="button" key={c} className={`swatch ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <button className="btn primary">Ajouter</button>
    </form>
  )
}
