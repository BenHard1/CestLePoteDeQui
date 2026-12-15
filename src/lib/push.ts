import { SUPABASE_URL } from '../config'
import { supabase } from './supabase'

export const pushSupported =
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
export const isStandalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

function b64urlToUint8(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')
  const bin = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function fetchPublicKey(): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/push`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.publicKey) {
    throw new Error(data.error || "La fonction d'envoi des notifications n'est pas encore installée")
  }
  return data.publicKey
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported) return null
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export async function enablePush(): Promise<void> {
  if (!pushSupported) {
    throw new Error(
      isIos && !isStandalone
        ? "Sur iPhone, ajoute d'abord l'app à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvre-la depuis l'icône."
        : 'Ce navigateur ne gère pas les notifications push.',
    )
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications refusées dans les réglages du téléphone.')

  const publicKey = await fetchPublicKey()
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (sub) {
    // Si la clé a changé, on se réabonne
    const current = sub.options.applicationServerKey
    const expected = b64urlToUint8(publicKey)
    const same =
      current &&
      new Uint8Array(current).length === expected.length &&
      new Uint8Array(current).every((b, i) => b === expected[i])
    if (!same) {
      await sub.unsubscribe()
      sub = null
    }
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64urlToUint8(publicKey),
    })
  }
  const json = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
  })
  if (error) throw error
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
