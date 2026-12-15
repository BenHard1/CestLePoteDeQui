# C'est le pote de qui ?

Application mobile (PWA) pour juger les exploits de ses potes : **Rage**, **Galère**, **Trop con**, **Autre**… et toutes les catégories que le groupe ajoute.

S'installe sur iPhone et Android depuis le navigateur (« Ajouter à l'écran d'accueil »), avec notifications push.

## Les règles

1. Un joueur **balance** une action d'un pote : qui, catégorie, description, et sa note de 1 à 10 (ex. un gros mot sur un jeu vidéo : 1/10, explose son écran : 10/10).
2. Tous les autres joueurs (sauf la personne visée) votent : **valide ou invalide**, puis une **note sur 10** si valide.
   La note de l'auteur compte comme un vote. **Tous les votes sont cachés** jusqu'au verdict.
3. La personne visée peut **se défendre** une fois : texte et/ou vocal de 30 s max, ou « J'assume ».
   Après la défense, chacun peut revoir son vote.
4. Le vote se **clôt** quand tout le monde a voté **et** que la personne visée a répondu, ou **au bout de 12 h**.
5. Verdict : majorité valide / invalide, **égalité = valide**. Si valide, la personne prend la **moyenne des notes** en points dans la catégorie.
6. Le **classement** additionne les points de toutes les catégories, avec le détail par catégorie.

Notifications : nouvelle accusation, défense, rappel 2 h avant la fin, verdict.

## Technique

- React + Vite + TypeScript, PWA (`vite-plugin-pwa`, service worker dans `src/sw.ts`)
- Supabase : Auth (email + mot de passe), base Postgres avec RLS, Storage (vocaux), Realtime, pg_cron (clôture à 12 h), pg_net
- Fonction Edge `push` (Web Push VAPID via `@pushforge/builder`)
- Hébergement : GitHub Pages (workflow `.github/workflows/deploy.yml`)

Toute la logique de jeu (votes cachés, clôture, calcul des points) est dans la base : `supabase/migrations/`.

## Installation

Voir [docs/SUPABASE.md](docs/SUPABASE.md).

## Développement

```bash
npm install
VITE_SUPABASE_ANON_KEY=... npm run dev
```
