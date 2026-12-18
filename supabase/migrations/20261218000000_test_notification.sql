-- Bouton « Envoyer une notif de test » dans Réglages : s'envoie une notification à soi-même.
create or replace function public.send_test_notification()
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_member() then raise exception 'Réservé aux membres du groupe'; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = auth.uid()) then
    raise exception 'Active d''abord les notifications sur ce téléphone';
  end if;
  perform private.notify(array[auth.uid()], '🔔 Test réussi', 'Les notifications marchent sur ce téléphone !', '#/reglages');
end;
$$;

revoke execute on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;
