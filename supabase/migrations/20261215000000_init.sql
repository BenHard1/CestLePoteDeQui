-- =============================================================================
-- C'est le pote de qui ? : schéma initial
-- À coller tel quel dans Supabase > SQL Editor (ou `supabase db push`).
-- =============================================================================

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

-- -----------------------------------------------------------------------------
-- Réglages privés (non exposés par l'API)
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.settings (
  key text primary key,
  value text not null
);

insert into private.settings (key, value) values
  -- Code à donner aux potes pour rejoindre le groupe. Change-le avec :
  -- update private.settings set value = 'TON-CODE' where key = 'group_code';
  ('group_code', 'POTES'),
  -- Adresse de la fonction qui envoie les notifications push.
  ('push_function_url', 'https://ttaiqmhoubijpxgiwvsy.supabase.co/functions/v1/push')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 30),
  emoji text not null default '😎' check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 30),
  emoji text not null default '🏷️' check (char_length(emoji) between 1 and 16),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position int not null default 100,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

insert into public.categories (name, emoji, color, position) values
  ('Rage', '😡', '#ef4444', 1),
  ('Galère', '😩', '#f59e0b', 2),
  ('Trop con', '🤡', '#8b5cf6', 3),
  ('Autre', '🎲', '#64748b', 4);

create table public.actions (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  title text not null check (char_length(trim(title)) between 1 and 140),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'closed')),
  votes_cast int not null default 1,
  created_at timestamptz not null default now(),
  closes_at timestamptz not null default now() + interval '12 hours',
  reminder_sent boolean not null default false,
  -- Résultat, rempli à la clôture
  closed_at timestamptz,
  valid_count int,
  invalid_count int,
  is_valid boolean,
  final_score numeric(4, 2),
  check (target_id <> author_id)
);
create index actions_status_idx on public.actions (status, closes_at);
create index actions_target_idx on public.actions (target_id);

-- Un vote par joueur et par action. La note de l'auteur est un vote comme un autre.
create table public.votes (
  action_id uuid not null references public.actions (id) on delete cascade,
  voter_id uuid not null references public.profiles (id) on delete cascade,
  is_valid boolean not null,
  score int check (score between 1 and 10),
  is_author boolean not null default false,
  revised boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (action_id, voter_id),
  check ((is_valid and score is not null) or (not is_valid and score is null))
);

-- Défense de la personne ciblée (texte et/ou vocal), ou « J'assume » (waived).
create table public.defenses (
  action_id uuid primary key references public.actions (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 2000),
  audio_path text,
  audio_seconds int check (audio_seconds between 1 and 30),
  waived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  url text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.is_member()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

create or replace function private.notify(p_users uuid[], p_title text, p_body text, p_url text)
returns void
language sql security definer
set search_path = public, pg_temp
as $$
  insert into public.notifications (user_id, title, body, url)
  select u, p_title, p_body, p_url from unnest(p_users) as u where u is not null;
$$;

create or replace function private.member_ids_except(p_excluded uuid[])
returns uuid[]
language sql stable security definer
set search_path = public, pg_temp
as $$
  select coalesce(array_agg(id), '{}') from public.profiles where id <> all (p_excluded);
$$;

create or replace function private.name_of(p_id uuid)
returns text
language sql stable security definer
set search_path = public, pg_temp
as $$
  select display_name from public.profiles where id = p_id;
$$;

-- -----------------------------------------------------------------------------
-- Rejoindre le groupe
-- -----------------------------------------------------------------------------
create or replace function public.join_group(p_code text, p_name text, p_emoji text default '😎')
returns public.profiles
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Connecte-toi d''abord';
  end if;
  select value into v_code from private.settings where key = 'group_code';
  if v_code is null or upper(trim(p_code)) <> upper(trim(v_code)) then
    raise exception 'Code du groupe incorrect';
  end if;
  insert into public.profiles (id, display_name, emoji)
  values (auth.uid(), trim(p_name), coalesce(nullif(trim(p_emoji), ''), '😎'))
  on conflict (id) do update set display_name = excluded.display_name, emoji = excluded.emoji
  returning * into v_profile;
  return v_profile;
end;
$$;

-- -----------------------------------------------------------------------------
-- Clôture d'une action
-- -----------------------------------------------------------------------------
create or replace function private.close_action(p_action uuid)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  a public.actions;
  v_valid int;
  v_invalid int;
  v_avg numeric;
  v_is_valid boolean;
  v_cat text;
  v_msg text;
begin
  select * into a from public.actions where id = p_action for update;
  if not found or a.status <> 'open' then
    return;
  end if;

  select count(*) filter (where is_valid),
         count(*) filter (where not is_valid),
         avg(score) filter (where is_valid)
    into v_valid, v_invalid, v_avg
    from public.votes where action_id = p_action;

  -- En cas d'égalité, « valide » l'emporte toujours.
  v_is_valid := v_valid >= v_invalid and v_valid > 0;

  update public.actions set
    status = 'closed',
    closed_at = now(),
    valid_count = v_valid,
    invalid_count = v_invalid,
    is_valid = v_is_valid,
    final_score = case when v_is_valid then round(v_avg, 2) else 0 end
  where id = p_action;

  select emoji || ' ' || name into v_cat from public.categories where id = a.category_id;

  if v_is_valid then
    v_msg := format('%s prend +%s pts %s (%s pour, %s contre)',
                    private.name_of(a.target_id), round(v_avg, 1), v_cat, v_valid, v_invalid);
  else
    v_msg := format('Action rejetée pour %s (%s pour, %s contre)',
                    private.name_of(a.target_id), v_valid, v_invalid);
  end if;

  perform private.notify(private.member_ids_except('{}'),
                         format('⚖️ Verdict : %s', a.title), v_msg, '#/action/' || a.id);
end;
$$;

-- Clôture si tout le monde (sauf la cible) a voté ET que la cible a répondu
-- (défense ou « J'assume »). Sinon, la clôture se fait au bout de 12 h.
create or replace function private.try_close(p_action uuid)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  a public.actions;
  v_expected int;
  v_cast int;
begin
  select * into a from public.actions where id = p_action;
  if not found or a.status <> 'open' then
    return;
  end if;
  if a.closes_at <= now() then
    perform private.close_action(p_action);
    return;
  end if;
  select count(*) into v_expected from public.profiles where id <> a.target_id;
  select count(*) into v_cast from public.votes where action_id = p_action;
  if v_cast >= v_expected and exists (select 1 from public.defenses where action_id = p_action) then
    perform private.close_action(p_action);
  end if;
end;
$$;

create or replace function private.cron_tick()
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  r record;
begin
  -- Clôture des votes expirés
  for r in select id from public.actions where status = 'open' and closes_at <= now() loop
    perform private.close_action(r.id);
  end loop;

  -- Rappel 2 h avant la fin à ceux qui n'ont pas voté (et à la cible si pas de défense)
  for r in
    select * from public.actions
    where status = 'open' and not reminder_sent and closes_at <= now() + interval '2 hours'
  loop
    perform private.notify(
      array(select p.id from public.profiles p
            where p.id <> r.target_id
              and not exists (select 1 from public.votes v where v.action_id = r.id and v.voter_id = p.id)),
      '⏰ Plus que 2 h pour voter',
      format('« %s » (%s)', r.title, private.name_of(r.target_id)),
      '#/action/' || r.id);
    if not exists (select 1 from public.defenses d where d.action_id = r.id) then
      perform private.notify(array[r.target_id], '⏰ Plus que 2 h pour te défendre',
                             format('« %s »', r.title), '#/action/' || r.id);
    end if;
    update public.actions set reminder_sent = true where id = r.id;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Actions côté joueurs (RPC)
-- -----------------------------------------------------------------------------
create or replace function public.create_action(
  p_target uuid, p_category uuid, p_title text, p_details text, p_score int)
returns public.actions
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  a public.actions;
  v_cat text;
begin
  if not public.is_member() then raise exception 'Réservé aux membres du groupe'; end if;
  if p_target = auth.uid() then raise exception 'Tu ne peux pas t''accuser toi-même'; end if;
  if p_score is null or p_score not between 1 and 10 then raise exception 'La note doit être entre 1 et 10'; end if;

  insert into public.actions (target_id, author_id, category_id, title, details)
  values (p_target, auth.uid(), p_category, trim(p_title), nullif(trim(coalesce(p_details, '')), ''))
  returning * into a;

  insert into public.votes (action_id, voter_id, is_valid, score, is_author)
  values (a.id, auth.uid(), true, p_score, true);

  select emoji || ' ' || name into v_cat from public.categories where id = a.category_id;

  perform private.notify(array[a.target_id],
    format('%s Tu es accusé·e par %s', v_cat, private.name_of(a.author_id)),
    format('« %s ». Défends-toi !', a.title), '#/action/' || a.id);
  perform private.notify(private.member_ids_except(array[a.target_id, a.author_id]),
    format('%s Nouvelle action contre %s', v_cat, private.name_of(a.target_id)),
    format('« %s ». À vos votes !', a.title), '#/action/' || a.id);

  perform private.try_close(a.id);
  select * into a from public.actions where id = a.id;
  return a;
end;
$$;

create or replace function public.cast_vote(p_action uuid, p_is_valid boolean, p_score int)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  a public.actions;
begin
  if not public.is_member() then raise exception 'Réservé aux membres du groupe'; end if;
  select * into a from public.actions where id = p_action;
  if not found then raise exception 'Action introuvable'; end if;
  if a.status <> 'open' or a.closes_at <= now() then raise exception 'Le vote est clos'; end if;
  if a.target_id = auth.uid() then raise exception 'Tu ne peux pas voter sur ta propre action'; end if;
  if p_is_valid and (p_score is null or p_score not between 1 and 10) then
    raise exception 'La note doit être entre 1 et 10';
  end if;

  insert into public.votes (action_id, voter_id, is_valid, score, is_author)
  values (p_action, auth.uid(), p_is_valid, case when p_is_valid then p_score end, a.author_id = auth.uid())
  on conflict (action_id, voter_id) do update set
    is_valid = excluded.is_valid,
    score = excluded.score,
    revised = true,
    updated_at = now();

  update public.actions set votes_cast = (select count(*) from public.votes where action_id = p_action)
  where id = p_action;

  perform private.try_close(p_action);
end;
$$;

create or replace function public.submit_defense(
  p_action uuid, p_body text, p_audio_path text, p_audio_seconds int, p_waived boolean default false)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  a public.actions;
begin
  select * into a from public.actions where id = p_action;
  if not found then raise exception 'Action introuvable'; end if;
  if a.target_id <> auth.uid() then raise exception 'Seule la personne visée peut se défendre'; end if;
  if a.status <> 'open' or a.closes_at <= now() then raise exception 'Le vote est clos'; end if;
  if exists (select 1 from public.defenses where action_id = p_action) then
    raise exception 'Tu as déjà répondu';
  end if;
  if not p_waived and nullif(trim(coalesce(p_body, '')), '') is null and p_audio_path is null then
    raise exception 'Écris un texte ou enregistre un vocal';
  end if;
  if p_audio_path is not null and p_audio_path not like auth.uid()::text || '/%' then
    raise exception 'Fichier audio invalide';
  end if;

  insert into public.defenses (action_id, author_id, body, audio_path, audio_seconds, waived)
  values (p_action, auth.uid(),
          case when p_waived then null else nullif(trim(coalesce(p_body, '')), '') end,
          case when p_waived then null else p_audio_path end,
          case when p_waived or p_audio_path is null then null else least(greatest(p_audio_seconds, 1), 30) end,
          p_waived);

  if p_waived then
    perform private.notify(private.member_ids_except(array[a.target_id]),
      format('🙇 %s assume', private.name_of(a.target_id)),
      format('« %s » : pas de défense.', a.title), '#/action/' || a.id);
  else
    perform private.notify(private.member_ids_except(array[a.target_id]),
      format('🛡️ %s se défend', private.name_of(a.target_id)),
      format('« %s ». Écoute-le et revois ton vote si tu veux.', a.title), '#/action/' || a.id);
  end if;

  perform private.try_close(p_action);
end;
$$;

-- Qui a déjà voté (sans révéler le vote)
create or replace function public.voted_members(p_action uuid)
returns table (voter_id uuid)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select v.voter_id from public.votes v where v.action_id = p_action and public.is_member();
$$;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_member() then raise exception 'Réservé aux membres du groupe'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

-- Envoi des notifications : chaque ligne insérée appelle la fonction Edge « push »
create or replace function private.dispatch_notification()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_url text;
begin
  select value into v_url from private.settings where key = 'push_function_url';
  if v_url is not null then
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return new;
end;
$$;

create trigger notifications_dispatch
after insert on public.notifications
for each row execute function private.dispatch_notification();

-- Les fonctions internes ne sont pas appelables depuis l'API
revoke all on all functions in schema private from public, anon, authenticated;
revoke execute on function public.join_group(text, text, text) from public, anon;
revoke execute on function public.create_action(uuid, uuid, text, text, int) from public, anon;
revoke execute on function public.cast_vote(uuid, boolean, int) from public, anon;
revoke execute on function public.submit_defense(uuid, text, text, int, boolean) from public, anon;
revoke execute on function public.voted_members(uuid) from public, anon;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.join_group(text, text, text) to authenticated;
grant execute on function public.create_action(uuid, uuid, text, text, int) to authenticated;
grant execute on function public.cast_vote(uuid, boolean, int) to authenticated;
grant execute on function public.submit_defense(uuid, text, text, int, boolean) to authenticated;
grant execute on function public.voted_members(uuid) to authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.actions enable row level security;
alter table public.votes enable row level security;
alter table public.defenses enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notifications enable row level security;

create policy "membres lisent les profils" on public.profiles
  for select to authenticated using (public.is_member() or id = auth.uid());
create policy "chacun modifie son profil" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "membres lisent les catégories" on public.categories
  for select to authenticated using (public.is_member());
create policy "membres ajoutent des catégories" on public.categories
  for insert to authenticated with check (public.is_member() and created_by = auth.uid());

create policy "membres lisent les actions" on public.actions
  for select to authenticated using (public.is_member());

-- Votes cachés : on ne voit que le sien tant que l'action n'est pas close.
create policy "votes cachés jusqu'à la clôture" on public.votes
  for select to authenticated using (
    public.is_member() and (
      voter_id = auth.uid()
      or exists (select 1 from public.actions a where a.id = action_id and a.status = 'closed')
    )
  );

create policy "membres lisent les défenses" on public.defenses
  for select to authenticated using (public.is_member());

create policy "chacun voit ses abonnements" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "chacun supprime ses abonnements" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

create policy "chacun lit ses notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- Stockage des vocaux de défense (30 s max, 2 Mo max)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('defenses', 'defenses', false, 2097152,
        array['audio/webm', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a'])
on conflict (id) do nothing;

create policy "membres écoutent les vocaux" on storage.objects
  for select to authenticated using (bucket_id = 'defenses' and public.is_member());
create policy "chacun dépose ses vocaux" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'defenses' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text
  );

-- -----------------------------------------------------------------------------
-- Temps réel (l'app se met à jour toute seule)
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table public.actions, public.defenses, public.categories, public.profiles;

-- -----------------------------------------------------------------------------
-- Tâche planifiée : clôture à 12 h et rappels, toutes les 5 minutes
-- -----------------------------------------------------------------------------
select cron.schedule('potes-tick', '*/5 * * * *', $$select private.cron_tick();$$);
