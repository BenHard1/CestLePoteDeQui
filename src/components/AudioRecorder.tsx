import { useEffect, useRef, useState } from 'react'

export const MAX_SECONDS = 30

function pickMime() {
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']
  return types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? ''
}

export type Recording = { blob: Blob; seconds: number; mime: string }

export function AudioRecorder({ onChange }: { onChange: (r: Recording | null) => void }) {
  const [state, setState] = useState<'idle' | 'recording' | 'done'>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const started = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => {
    window.clearInterval(timer.current)
    rec.current?.stream.getTracks().forEach((t) => t.stop())
  }, [])

  async function start() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = pickMime()
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      const chunks: Blob[] = []
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        window.clearInterval(timer.current)
        const seconds = Math.min(MAX_SECONDS, Math.max(1, Math.round((Date.now() - started.current) / 1000)))
        const type = (r.mimeType || mime || 'audio/webm').split(';')[0]
        const blob = new Blob(chunks, { type })
        setUrl(URL.createObjectURL(blob))
        setState('done')
        onChange({ blob, seconds, mime: type })
      }
      rec.current = r
      started.current = Date.now()
      r.start()
      setState('recording')
      setElapsed(0)
      timer.current = window.setInterval(() => {
        const s = (Date.now() - started.current) / 1000
        setElapsed(s)
        if (s >= MAX_SECONDS && r.state === 'recording') r.stop()
      }, 200)
    } catch {
      setError("Impossible d'accéder au micro. Autorise-le dans les réglages.")
    }
  }

  function stop() {
    if (rec.current?.state === 'recording') rec.current.stop()
  }

  function reset() {
    if (url) URL.revokeObjectURL(url)
    setUrl(null)
    setState('idle')
    onChange(null)
  }

  return (
    <div className="recorder">
      {state === 'idle' && (
        <button type="button" className="btn ghost" onClick={start}>
          🎙️ Enregistrer un vocal ({MAX_SECONDS} s max)
        </button>
      )}
      {state === 'recording' && (
        <div className="row">
          <span className="rec-dot" /> {Math.floor(elapsed)} s / {MAX_SECONDS} s
          <div className="bar"><div style={{ width: `${(elapsed / MAX_SECONDS) * 100}%` }} /></div>
          <button type="button" className="btn small" onClick={stop}>⏹ Stop</button>
        </div>
      )}
      {state === 'done' && url && (
        <div className="row">
          <audio controls src={url} />
          <button type="button" className="btn small ghost" onClick={reset}>Refaire</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
