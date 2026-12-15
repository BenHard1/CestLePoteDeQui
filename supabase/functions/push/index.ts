// Fonction Edge « push » : envoie les notifications Web Push.
//
// GET  -> { publicKey }  : clé publique VAPID pour abonner les téléphones
// POST { id }            : envoie la notification `id` (appelé par la base)
//
// Secrets à définir (Edge Functions > Secrets) :
//   VAPID_PRIVATE_JWK  la clé privée générée dans l'app (page #/setup)
//   VAPID_CONTACT      optionnel, ex. mailto:toi@exemple.fr
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.
//
// Déployer avec la vérification JWT désactivée : la fonction n'envoie que des
// notifications déjà créées par la base, une seule fois chacune.

import { createClient } from "npm:@supabase/supabase-js@2";
import { buildPushHTTPRequest } from "npm:@pushforge/builder@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function loadJwk(): JsonWebKey | null {
  const raw = Deno.env.get("VAPID_PRIVATE_JWK");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function publicKeyFromJwk(jwk: JsonWebKey): string {
  const x = b64urlToBytes(jwk.x!);
  const y = b64urlToBytes(jwk.y!);
  const out = new Uint8Array(65);
  out[0] = 0x04;
  out.set(x, 1);
  out.set(y, 33);
  return bytesToB64url(out);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const jwk = loadJwk();
  if (!jwk) return json({ error: "VAPID_PRIVATE_JWK manquant ou invalide" }, 500);

  if (req.method === "GET") {
    return json({ publicKey: publicKeyFromJwk(jwk) });
  }

  if (req.method !== "POST") return json({ error: "Méthode non gérée" }, 405);

  let id: number;
  try {
    id = Number((await req.json()).id);
  } catch {
    return json({ error: "Corps invalide" }, 400);
  }
  if (!Number.isFinite(id)) return json({ error: "id manquant" }, 400);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // On « réserve » la notification : un seul envoi même si appelée deux fois.
  const { data: claimed, error } = await admin
    .from("notifications")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", id)
    .is("sent_at", null)
    .select("id, user_id, title, body, url")
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!claimed) return json({ skipped: true });

  const { data: subs, error: subsError } = await admin
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", claimed.user_id);
  if (subsError) return json({ error: subsError.message }, 500);

  const contact = Deno.env.get("VAPID_CONTACT") ?? "mailto:potes@example.com";
  let sent = 0;
  const gone: string[] = [];

  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        const { endpoint, headers, body } = await buildPushHTTPRequest({
          privateJWK: jwk,
          subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          message: {
            payload: { title: claimed.title, body: claimed.body, url: claimed.url, tag: `n${claimed.id}` },
            adminContact: contact,
            options: { ttl: 12 * 3600, urgency: "high" },
          },
        });
        const res = await fetch(endpoint, { method: "POST", headers, body });
        if (res.status === 404 || res.status === 410) gone.push(s.endpoint);
        else if (res.ok) sent++;
        else console.error("push refusé", res.status, await res.text());
      } catch (e) {
        console.error("push en erreur", e);
      }
    }),
  );

  if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);

  return json({ sent, removed: gone.length });
});
