-- =============================================================================
-- Droits d'accès explicites pour l'API.
-- Les nouveaux projets Supabase ne donnent plus automatiquement accès aux
-- tables : sans ces GRANT, l'app reçoit « permission denied for table ... ».
-- La sécurité ligne par ligne (RLS) reste appliquée par-dessus.
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

grant select, update on public.profiles to authenticated;
grant select, insert on public.categories to authenticated;
grant select on public.actions to authenticated;
grant select on public.votes to authenticated;
grant select on public.defenses to authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select on public.notifications to authenticated;

-- La fonction Edge « push » lit les abonnements et marque les notifications envoyées
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
