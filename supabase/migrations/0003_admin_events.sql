-- Lets signed-in staff record sign-ins and exports in the audit log
-- without granting INSERT on audit_logs itself (append-only, server-written).
create or replace function public.log_admin_event(p_action text, p_table text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if p_action not in ('LOGIN', 'EXPORT') then
    raise exception 'invalid action';
  end if;
  if not exists (select 1 from public.user_roles where user_id = auth.uid()) then
    raise exception 'not staff';
  end if;
  insert into public.audit_logs(actor, action, table_name, record_id, changes)
  values (auth.uid(), p_action, left(coalesce(p_table, 'session'), 60), null, null);
end;
$$;

revoke all on function public.log_admin_event(text, text) from public, anon;
grant execute on function public.log_admin_event(text, text) to authenticated;
