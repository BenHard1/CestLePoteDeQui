import { useState } from 'react'
import type { FormEvent } from 'react'
import { useStore } from '../lib/store'
import { errorMessage, supabase } from '../lib/supabase'

export const EMOJIS = ['😎', '🤠', '🥸', '🤓', '😈', '👻', '🐸', '🦊', '🐻', '🐵', '🦄', '🐙', '🍕', '🔥', '💀', '🤖', '👽', '🦖', '🐷', '🐔']

export function JoinPage() {
  const { refreshProfile, profileError } = useStore()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('😎')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { error } = await supabase.rpc('join_group', { p_code: code, p_name: name, p_emoji: emoji })
      if (error) throw error
      const profile = await refreshProfile()
      if (!profile) throw new Error("Inscription faite, mais impossible de relire ton profil. Vérifie que tout le script SQL a bien été lancé.")
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="center-page">
      <h1>Rejoindre le groupe</h1>
      <form className="card form" onSubmit={submit}>
        <label>Ton pseudo<input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div>
          <span className="label">Ton avatar</span>
          <div className="emoji-grid">
            {EMOJIS.map((e) => (
              <button type="button" key={e} className={e === emoji ? 'on' : ''} onClick={() => setEmoji(e)}>{e}</button>
            ))}
          </div>
        </div>
        <label>Code du groupe<input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Demande-le au créateur" /></label>
        {(error || profileError) && <p className="error">{error || profileError}</p>}
        <button className="btn primary" disabled={busy}>{busy ? '…' : 'Rejoindre'}</button>
        <button type="button" className="btn ghost" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
      </form>
    </div>
  )
}
