import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SUPABASE_URL } from '../config'
import { generateVapidJwk } from '../lib/vapid'

// Page d'aide à l'installation : génère la clé privée des notifications
// directement dans le navigateur, à coller dans les secrets Supabase.
export function SetupPage() {
  const [jwk, setJwk] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  async function check() {
    setStatus('Vérification…')
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/push`)
      const data = await res.json()
      setStatus(data.publicKey ? '✅ La fonction push répond, les notifications sont prêtes.' : `❌ ${data.error ?? res.status}`)
    } catch {
      setStatus("❌ La fonction push n'est pas joignable (pas encore déployée ?)")
    }
  }

  return (
    <div className="page">
      <Link to="/" className="back">← Retour</Link>
      <header className="page-head"><h1>Installation</h1></header>
      <section className="card form">
        <h3>1. Clé des notifications</h3>
        <p className="muted small">
          Génère la clé une seule fois, puis colle-la dans Supabase → Edge Functions → Secrets, sous le nom <code>VAPID_PRIVATE_JWK</code>. Elle
          est créée dans ton navigateur et n'est envoyée nulle part. Ne la partage pas.
        </p>
        {!jwk && <button className="btn primary" onClick={async () => setJwk(await generateVapidJwk())}>Générer la clé</button>}
        {jwk && (
          <>
            <textarea readOnly rows={4} value={jwk} onFocus={(e) => e.target.select()} />
            <button
              className="btn primary"
              onClick={async () => {
                await navigator.clipboard.writeText(jwk)
                setCopied(true)
              }}
            >
              {copied ? 'Copié ✓' : 'Copier'}
            </button>
          </>
        )}
      </section>
      <section className="card form">
        <h3>2. Vérifier</h3>
        <button className="btn ghost" onClick={check}>Tester la fonction push</button>
        {status && <p>{status}</p>}
      </section>
    </div>
  )
}
