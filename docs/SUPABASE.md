# Mise en place de Supabase

Projet : `https://ttaiqmhoubijpxgiwvsy.supabase.co`. Compte environ 15 minutes.

> Ne mets **jamais** la clé `service_role` dans le code, dans le chat ou dans GitHub. La fonction Edge la reçoit automatiquement.

## 1. Clé publique (anon)

**Project Settings → API Keys** : copie la clé **anon public** (ou **publishable**, `sb_publishable_…`).
Elle est faite pour être publique : envoie-la dans le chat, elle ira dans `src/config.ts`.

## 2. Connexion

**Authentication → Sign In / Providers → Email** :

- laisse **Email** activé ;
- **désactive « Confirm email »**.

Pourquoi email + mot de passe plutôt qu'un lien magique : sur iPhone, l'app installée n'a pas les mêmes cookies que Safari, donc un lien reçu par mail ouvrirait Safari et pas l'app. Et l'envoi de mails par défaut de Supabase n'envoie qu'aux membres de ton équipe Supabase, pas à tes potes.

**Authentication → URL Configuration** : *Site URL* = `https://benhard1.github.io/CestLePoteDeQui/`

## 3. Base de données

**SQL Editor → New query** : colle tout le fichier [`supabase/migrations/20261215000000_init.sql`](../supabase/migrations/20261215000000_init.sql), puis **Run**.
Fais pareil avec [`supabase/migrations/20261216000000_grants.sql`](../supabase/migrations/20261216000000_grants.sql) (les droits d'accès des tables), puis [`supabase/migrations/20261218000000_test_notification.sql`](../supabase/migrations/20261218000000_test_notification.sql) (bouton de notif de test).

Ça crée les tables, les règles de sécurité, le stockage des vocaux, le temps réel et la tâche qui clôt les votes à 12 h.

Puis choisis le **code du groupe** (à donner à tes potes pour qu'ils rejoignent) :

```sql
update private.settings set value = 'TON-CODE-SECRET' where key = 'group_code';
```

Par défaut le code est `POTES` : change-le, l'app est publique.

## 4. Fonction d'envoi des notifications

**Edge Functions → Deploy a new function → Via Editor** :

1. Nom : `push` (exactement).
2. Remplace le code par le contenu de [`supabase/functions/push/index.ts`](../supabase/functions/push/index.ts).
3. **Deploy**.
4. Dans les réglages de la fonction (**Details / Settings**), **désactive « Enforce JWT verification »** (Verify JWT), puis enregistre.
   C'est la base qui appelle la fonction, sans jeton. La fonction n'envoie que les notifications déjà créées par la base, une seule fois chacune.

## 5. Clé des notifications

1. Ouvre `https://benhard1.github.io/CestLePoteDeQui/#/setup` et touche **Générer la clé**, puis **Copier**.
2. **Edge Functions → Secrets → Add new secret** :
   - `VAPID_PRIVATE_JWK` = la clé copiée ;
   - (facultatif) `VAPID_CONTACT` = `mailto:ton-adresse@exemple.fr`.
3. Reviens sur `#/setup` et touche **Tester la fonction push** : tu dois voir ✅.

Ne régénère pas la clé ensuite, sinon chacun devra réactiver les notifications.

## 6. Sur les téléphones

- **iPhone** (iOS 16.4 ou plus) : ouvre le lien dans **Safari** → **Partager** → **Sur l'écran d'accueil**, puis ouvre l'app depuis l'icône. Les notifications ne marchent que comme ça.
- **Android** : ouvre le lien dans Chrome → menu ⋮ → **Installer l'application**.
- Crée ton compte, entre le code du groupe, puis **Réglages → Activer sur ce téléphone**.

## En cas de souci

- Notifications qui n'arrivent pas : **Edge Functions → push → Logs**, et dans le SQL Editor
  `select * from net._http_response order by created desc limit 10;`
- Vérifier la tâche planifiée : `select * from cron.job;`
