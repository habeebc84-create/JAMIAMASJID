-- Jamia Masjid Devapatla — security: permission functions, guards, finance
-- operations, user administration and Row Level Security.
--
-- Model: every administrator has ONE designation (super_admin / imam / treasurer /
-- editor) and an individual set of module × action permissions. Super Admins
-- implicitly hold everything; the modules users, permissions, security and
-- audit_logs are Super-Admin-only and can never be granted to anyone else.
-- Checks run on EVERY query (no caching), so a revoked permission, a suspended
-- account or a revoked session is denied immediately.

-- =====================================================================
-- Core checks
-- =====================================================================

-- The caller's account is usable right now: active, password changed, MFA done
-- if required, session not revoked, and a designation assigned.
create or replace function jamia.session_ok() returns boolean
language sql stable security definer set search_path = jamia as $$
  select coalesce((
    select p.status = 'active'
       and not p.must_change_password
       and (not p.mfa_required or coalesce(jamia_auth.jwt()->>'aal', 'aal1') = 'aal2')
       and (p.sessions_revoked_at is null
            or coalesce((jamia_auth.jwt()->>'iat')::bigint, 0) > floor(extract(epoch from p.sessions_revoked_at))::bigint)
       and exists (select 1 from jamia.user_roles r where r.user_id = p.id)
    from jamia.profiles p
    where p.id = jamia_auth.uid()
  ), false);
$$;

create or replace function jamia.is_super_admin() returns boolean
language sql stable security definer set search_path = jamia as $$
  select jamia.session_ok() and exists (
    select 1 from jamia.user_roles r where r.user_id = jamia_auth.uid() and r.role_key = 'super_admin'
  );
$$;

create or replace function jamia.has_perm(p_module text, p_action text) returns boolean
language sql stable security definer set search_path = jamia as $$
  select jamia.session_ok() and exists (select 1 from jamia.permissions c where c.module = p_module and c.action = p_action) and (
    exists (select 1 from jamia.user_roles r where r.user_id = jamia_auth.uid() and r.role_key = 'super_admin')
    or exists (
      select 1
      from jamia.user_permissions up
      join jamia.permissions c on c.module = up.module and c.action = up.action
      where up.user_id = jamia_auth.uid() and up.module = p_module and up.action = p_action and not c.super_admin_only
    )
  );
$$;

-- True when the statement comes from the public API as a signed-in user or jamia_anon
-- (not the service role, migrations or the SQL editor).
create or replace function jamia.is_api_call() returns boolean
language sql stable as $$
  select current_user in ('jamia_authenticated', 'jamia_anon');
$$;

-- Everything the app needs to gate the current request, in one round trip.
create or replace function jamia.my_admin_context() returns jsonb
language sql stable security definer set search_path = jamia as $$
  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'full_name', p.full_name,
    'status', p.status,
    'must_change_password', p.must_change_password,
    'mfa_required', p.mfa_required,
    'aal', coalesce(jamia_auth.jwt()->>'aal', 'aal1'),
    'session_valid', (p.sessions_revoked_at is null
       or coalesce((jamia_auth.jwt()->>'iat')::bigint, 0) > floor(extract(epoch from p.sessions_revoked_at))::bigint),
    'designation', (select r.role_key from jamia.user_roles r where r.user_id = p.id),
    'permissions', coalesce((
      select jsonb_agg(up.module || ':' || up.action order by up.module, up.action)
      from jamia.user_permissions up
      join jamia.permissions c on c.module = up.module and c.action = up.action
      where up.user_id = p.id and not c.super_admin_only
    ), '[]'::jsonb),
    'unread_notifications', (select count(*) from jamia.notifications n where n.user_id = p.id and n.read_at is null)
  )
  from jamia.profiles p
  where p.id = jamia_auth.uid();
$$;

-- Names of staff for "recorded by" columns (no emails, no status), staff only.
create or replace function jamia.staff_directory() returns table (id uuid, full_name text, username text)
language sql stable security definer set search_path = jamia as $$
  select p.id, p.full_name, p.username from jamia.profiles p where jamia.session_ok();
$$;

create or replace function jamia.notify_perm_holders(p_module text, p_action text, p_title text, p_link text, p_exclude uuid)
returns void language sql security definer set search_path = jamia as $$
  insert into jamia.notifications(user_id, title, link)
  select p.id, p_title, p_link
  from jamia.profiles p
  join jamia.user_roles r on r.user_id = p.id
  where p.status = 'active' and p.id is distinct from p_exclude
    and (r.role_key = 'super_admin' or exists (
      select 1 from jamia.user_permissions up where up.user_id = p.id and up.module = p_module and up.action = p_action));
$$;
revoke all on function jamia.notify_perm_holders(text, text, text, text, uuid) from public, jamia_anon, jamia_authenticated;

-- =====================================================================
-- New auth users → profile (only when provisioned by the Super Admin)
-- =====================================================================
-- app_metadata can only be written with the service role, so a self-signup
-- (which must also be disabled in Supabase Auth settings) never gets a profile.
create or replace function jamia.handle_new_user() returns trigger
language plpgsql security definer set search_path = jamia as $$
begin
  if coalesce(new.raw_app_meta_data->>'jm_provisioned', '') = 'true' then
    insert into jamia.profiles (id, username, full_name, auth_email, created_by, must_change_password)
    values (
      new.id,
      lower(new.raw_app_meta_data->>'username'),
      new.raw_app_meta_data->>'full_name',
      lower(new.email),
      nullif(new.raw_app_meta_data->>'created_by', '')::uuid,
      true
    );
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on jamia_auth.users
  for each row execute function jamia.handle_new_user();

-- =====================================================================
-- Guards (run as the caller; skipped only for trusted server roles)
-- =====================================================================

-- Publishing / unpublishing needs the module's "publish" permission.
create or replace function jamia.guard_publish() returns trigger
language plpgsql as $$
declare m text := tg_argv[0];
begin
  if not jamia.is_api_call() then return new; end if;
  if tg_table_name = 'announcements' then
    m := case when new.category = 'religious' then 'religious_content' else 'announcements' end;
  end if;
  if (tg_op = 'INSERT' and new.status <> 'draft')
     or (tg_op = 'UPDATE' and new.status is distinct from old.status) then
    if not jamia.has_perm(m, 'publish') then
      raise exception 'publishing requires the % publish permission', m using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger prayer_schedules_publish before insert or update on jamia.prayer_schedules
  for each row execute function jamia.guard_publish('prayers');
create trigger prayer_overrides_publish before insert or update on jamia.prayer_overrides
  for each row execute function jamia.guard_publish('prayers');
create trigger announcements_publish before insert or update on jamia.announcements
  for each row execute function jamia.guard_publish('announcements');
create trigger events_publish before insert or update on jamia.events
  for each row execute function jamia.guard_publish('events');
create trigger education_publish before insert or update on jamia.educational_programmes
  for each row execute function jamia.guard_publish('education');
create trigger community_publish before insert or update on jamia.community_services
  for each row execute function jamia.guard_publish('community');
create trigger media_publish before insert or update on jamia.media_assets
  for each row execute function jamia.guard_publish('gallery');
create trigger committee_publish before insert or update on jamia.committee_members
  for each row execute function jamia.guard_publish('committee');
create trigger pages_publish before insert or update on jamia.content_pages
  for each row execute function jamia.guard_publish('content');
create trigger purposes_publish before insert or update on jamia.donation_purposes
  for each row execute function jamia.guard_publish('donations');

-- Approvals: each needs the module's "approve" permission and stamps the approver.
create or replace function jamia.guard_approvals() returns trigger
language plpgsql as $$
begin
  if not jamia.is_api_call() then return new; end if;

  if tg_table_name = 'prayer_schedules' then
    if new.approved_by is distinct from (case when tg_op = 'UPDATE' then old.approved_by end) and new.approved_by is not null then
      if not jamia.has_perm('prayers', 'approve') or new.approved_by <> jamia_auth.uid() then
        raise exception 'only someone with prayer approval permission can approve, as themselves' using errcode = '42501';
      end if;
      new.approved_at := now();
    end if;

  elsif tg_table_name = 'educational_programmes' then
    if new.approved_by_religious_authority and (tg_op = 'INSERT' or not old.approved_by_religious_authority) then
      if not jamia.has_perm('education', 'approve') then
        raise exception 'only the religious authority can approve educational content' using errcode = '42501';
      end if;
      new.approved_by := jamia_auth.uid();
    end if;

  elsif tg_table_name = 'community_services' then
    if new.confirmed_by_committee and (tg_op = 'INSERT' or not old.confirmed_by_committee) then
      if not jamia.has_perm('community', 'approve') then
        raise exception 'only an approver can confirm a community service' using errcode = '42501';
      end if;
    end if;

  elsif tg_table_name = 'media_assets' then
    if new.permission_status = 'granted' and (tg_op = 'INSERT' or old.permission_status <> 'granted') then
      if not jamia.has_perm('gallery', 'approve') then
        raise exception 'recording photographer permission requires gallery approval permission' using errcode = '42501';
      end if;
      new.permission_recorded_by := jamia_auth.uid();
      new.permission_recorded_at := now();
    end if;

  elsif tg_table_name = 'translations' then
    if new.reviewed and (tg_op = 'INSERT' or not old.reviewed) then
      if not jamia.has_perm('translations', 'approve') then
        raise exception 'marking a translation reviewed requires approval permission' using errcode = '42501';
      end if;
      new.reviewed_by := jamia_auth.uid();
    end if;

  elsif tg_table_name = 'verified_payment_details' then
    if new.verified_by is not null and (tg_op = 'INSERT' or old.verified_by is null) then
      if not jamia.has_perm('donations', 'approve') or new.verified_by <> jamia_auth.uid() then
        raise exception 'payment details must be verified by a second, authorised person' using errcode = '42501';
      end if;
      new.verified_at := now();
    end if;
    if new.is_active and (tg_op = 'INSERT' or not old.is_active) and not jamia.has_perm('donations', 'approve') then
      raise exception 'activating payment details requires approval permission' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger prayer_schedules_approve before insert or update on jamia.prayer_schedules
  for each row execute function jamia.guard_approvals();
create trigger education_approve before insert or update on jamia.educational_programmes
  for each row execute function jamia.guard_approvals();
create trigger community_approve before insert or update on jamia.community_services
  for each row execute function jamia.guard_approvals();
create trigger media_approve before insert or update on jamia.media_assets
  for each row execute function jamia.guard_approvals();
create trigger translations_approve before insert or update on jamia.translations
  for each row execute function jamia.guard_approvals();
create trigger payment_approve before insert or update on jamia.verified_payment_details
  for each row execute function jamia.guard_approvals();

-- mosque_settings: each column group needs its own permission.
create or replace function jamia.guard_settings() returns trigger
language plpgsql as $$
begin
  if not jamia.is_api_call() then return new; end if;
  if new.ramadan_mode is distinct from old.ramadan_mode and not jamia.has_perm('prayers', 'publish') then
    raise exception 'Ramadan mode requires prayer publish permission' using errcode = '42501';
  end if;
  if new.donations_enabled is distinct from old.donations_enabled and not jamia.has_perm('donations', 'approve') then
    raise exception 'enabling donations requires donation approval permission' using errcode = '42501';
  end if;
  if new.publish_financial_summary is distinct from old.publish_financial_summary and not jamia.has_perm('reports', 'publish') then
    raise exception 'publishing financial summaries requires report publish permission' using errcode = '42501';
  end if;
  if (new.contact_phone, new.contact_email, new.visitor_info, new.accessibility_info, new.history_text)
     is distinct from (old.contact_phone, old.contact_email, old.visitor_info, old.accessibility_info, old.history_text)
     and not jamia.has_perm('content', 'publish') then
    raise exception 'public masjid details require content publish permission' using errcode = '42501';
  end if;
  if new.prayer_times_updated_at is distinct from old.prayer_times_updated_at and not jamia.has_perm('prayers', 'edit') then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  new.updated_by := jamia_auth.uid();
  return new;
end $$;
create trigger settings_guard before update on jamia.mosque_settings
  for each row execute function jamia.guard_settings();

-- Super-Admin-only permissions can never be stored as individual grants.
create or replace function jamia.guard_user_permission() returns trigger
language plpgsql security definer set search_path = jamia as $$
begin
  if exists (select 1 from jamia.permissions c where c.module = new.module and c.action = new.action and c.super_admin_only) then
    raise exception 'the % module is reserved for the Super Admin', new.module using errcode = '42501';
  end if;
  return new;
end $$;
create trigger user_permissions_guard before insert or update on jamia.user_permissions
  for each row execute function jamia.guard_user_permission();

-- =====================================================================
-- User administration (Super Admin only)
-- =====================================================================
create or replace function jamia.require_super_admin() returns void
language plpgsql stable security definer set search_path = jamia as $$
begin
  if not jamia.is_super_admin() then
    raise exception 'Super Admin only' using errcode = '42501';
  end if;
end $$;

create or replace function jamia.kill_sessions(p_user uuid) returns void
language plpgsql security definer set search_path = jamia as $$
begin
  update jamia.profiles set sessions_revoked_at = now() where id = p_user;
  -- Also drop refresh tokens so the user cannot obtain a new access token.
  begin
    execute 'delete from jamia_auth.sessions where user_id = $1' using p_user;
  exception when undefined_table or insufficient_privilege then
    null; -- the sessions_revoked_at check above still denies every existing token
  end;
end $$;
revoke all on function jamia.kill_sessions(uuid) from public, jamia_anon, jamia_authenticated;

create or replace function jamia.admin_set_designation(p_user uuid, p_role text, p_apply_template boolean default true)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  perform jamia.require_super_admin();
  if p_user = jamia_auth.uid() then
    raise exception 'you cannot change your own designation' using errcode = '42501';
  end if;
  if not exists (select 1 from jamia.roles where key = p_role) then
    raise exception 'unknown designation' using errcode = '22023';
  end if;
  if not exists (select 1 from jamia.profiles where id = p_user) then
    raise exception 'unknown user' using errcode = '22023';
  end if;
  insert into jamia.user_roles(user_id, role_key, granted_by) values (p_user, p_role, jamia_auth.uid())
  on conflict (user_id) do update set role_key = excluded.role_key, granted_by = excluded.granted_by, granted_at = now();
  if p_role = 'super_admin' then
    delete from jamia.user_permissions where user_id = p_user; -- implicit full access
  elsif p_apply_template then
    delete from jamia.user_permissions where user_id = p_user;
    insert into jamia.user_permissions(user_id, module, action, granted_by)
    select p_user, t.module, t.action, jamia_auth.uid()
    from jamia.role_permission_templates t
    join jamia.permissions c on c.module = t.module and c.action = t.action
    where t.role_key = p_role and not c.super_admin_only;
  end if;
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (jamia_auth.uid(), 'DESIGNATION_SET', 'user_roles', p_user::text, jsonb_build_object('designation', p_role, 'template_applied', p_apply_template));
  insert into jamia.notifications(user_id, title, link) values (p_user, 'Your designation was updated', '/admin');
end $$;

-- Replace a user's individual permissions with exactly p_keys ('module:action').
create or replace function jamia.admin_set_permissions(p_user uuid, p_keys text[])
returns int language plpgsql security definer set search_path = jamia as $$
declare n int;
begin
  perform jamia.require_super_admin();
  if p_user = jamia_auth.uid() then
    raise exception 'you cannot change your own permissions' using errcode = '42501';
  end if;
  if exists (select 1 from jamia.user_roles where user_id = p_user and role_key = 'super_admin') then
    raise exception 'Super Admins hold every permission implicitly' using errcode = '22023';
  end if;
  if not exists (select 1 from jamia.user_roles where user_id = p_user) then
    raise exception 'assign a designation first' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_keys, '{}')) k
    join jamia.permissions c on c.module = split_part(k, ':', 1) and c.action = split_part(k, ':', 2)
    where c.super_admin_only
  ) then
    raise exception 'Super-Admin-only modules cannot be granted' using errcode = '42501';
  end if;
  delete from jamia.user_permissions where user_id = p_user;
  insert into jamia.user_permissions(user_id, module, action, granted_by)
  select distinct p_user, c.module, c.action, jamia_auth.uid()
  from unnest(coalesce(p_keys, '{}')) k
  join jamia.permissions c on c.module = split_part(k, ':', 1) and c.action = split_part(k, ':', 2);
  get diagnostics n = row_count;
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (jamia_auth.uid(), 'PERMISSIONS_SET', 'user_permissions', p_user::text,
          jsonb_build_object('permissions', (select coalesce(jsonb_agg(module || ':' || action order by module, action), '[]'::jsonb) from jamia.user_permissions where user_id = p_user)));
  insert into jamia.notifications(user_id, title, link) values (p_user, 'Your access permissions were updated', '/admin');
  return n;
end $$;

create or replace function jamia.admin_update_profile(p_user uuid, p_full_name text, p_mfa_required boolean)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  perform jamia.require_super_admin();
  if p_full_name is null or char_length(trim(p_full_name)) not between 2 and 120 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  update jamia.profiles set full_name = trim(p_full_name), mfa_required = coalesce(p_mfa_required, mfa_required) where id = p_user;
  if not found then raise exception 'unknown user' using errcode = '22023'; end if;
end $$;

create or replace function jamia.admin_set_status(p_user uuid, p_status text)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  perform jamia.require_super_admin();
  if p_user = jamia_auth.uid() then
    raise exception 'you cannot suspend or reactivate yourself' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  update jamia.profiles set status = p_status where id = p_user;
  if not found then raise exception 'unknown user' using errcode = '22023'; end if;
  if p_status = 'suspended' then
    perform jamia.kill_sessions(p_user);
  end if;
  insert into jamia.audit_logs(actor, action, table_name, record_id)
  values (jamia_auth.uid(), case when p_status = 'suspended' then 'SUSPEND' else 'REACTIVATE' end, 'profiles', p_user::text);
end $$;

create or replace function jamia.admin_revoke_sessions(p_user uuid)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  perform jamia.require_super_admin();
  perform jamia.kill_sessions(p_user);
  insert into jamia.audit_logs(actor, action, table_name, record_id) values (jamia_auth.uid(), 'SESSIONS_REVOKED', 'profiles', p_user::text);
end $$;

-- Called after the server has set a new temporary password with the service role.
create or replace function jamia.admin_mark_password_reset(p_user uuid)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  perform jamia.require_super_admin();
  update jamia.profiles set must_change_password = true where id = p_user;
  if not found then raise exception 'unknown user' using errcode = '22023'; end if;
  perform jamia.kill_sessions(p_user);
  insert into jamia.audit_logs(actor, action, table_name, record_id) values (jamia_auth.uid(), 'PASSWORD_RESET', 'profiles', p_user::text);
end $$;

-- ---------- service-role-only helpers (server code, never the browser) ----------
create or replace function jamia.service_complete_password_change(p_user uuid)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  update jamia.profiles set must_change_password = false where id = p_user;
  insert into jamia.audit_logs(actor, action, table_name, record_id) values (p_user, 'PASSWORD_CHANGE', 'profiles', p_user::text);
end $$;

-- Fixed-window limiter shared by all server instances. Returns true when allowed.
create or replace function jamia.service_login_attempt(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = jamia as $$
declare a int;
begin
  insert into jamia.login_attempts(key, window_start, attempts) values (p_key, now(), 1)
  on conflict (key) do update set
    attempts = case when jamia.login_attempts.window_start < now() - make_interval(secs => p_window_seconds) then 1 else jamia.login_attempts.attempts + 1 end,
    window_start = case when jamia.login_attempts.window_start < now() - make_interval(secs => p_window_seconds) then now() else jamia.login_attempts.window_start end
  returning attempts into a;
  delete from jamia.login_attempts where window_start < now() - interval '1 day';
  return a <= p_limit;
end $$;

create or replace function jamia.service_clear_login_attempts(p_key text)
returns void language sql security definer set search_path = jamia as $$
  delete from jamia.login_attempts where key = p_key;
$$;

create or replace function jamia.service_log_failed_login(p_username text)
returns void language sql security definer set search_path = jamia as $$
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (null, 'LOGIN_FAILED', 'session', null, jsonb_build_object('username', left(lower(p_username), 40)));
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'jamia.service_complete_password_change(uuid)',
    'jamia.service_login_attempt(text, int, int)',
    'jamia.service_clear_login_attempts(text)',
    'jamia.service_log_failed_login(text)'
  ] loop
    execute format('revoke all on function %s from public, jamia_anon, jamia_authenticated', f);
    execute format('grant execute on function %s to jamia_service_role', f);
  end loop;
end $$;

-- Lets the signed-in admin record their own session events.
create or replace function jamia.log_admin_event(p_action text, p_table text, p_detail jsonb default null)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  if jamia_auth.uid() is null or not exists (select 1 from jamia.profiles where id = jamia_auth.uid()) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_action not in ('LOGIN', 'LOGOUT', 'EXPORT', 'MFA') then
    raise exception 'invalid action' using errcode = '22023';
  end if;
  if p_action = 'EXPORT' and not jamia.session_ok() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_action = 'LOGIN' then
    update jamia.profiles set last_login_at = now() where id = jamia_auth.uid();
  end if;
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (jamia_auth.uid(), p_action, left(coalesce(p_table, 'session'), 60), null, p_detail);
end $$;
revoke all on function jamia.log_admin_event(text, text, jsonb) from public, jamia_anon;
grant execute on function jamia.log_admin_event(text, text, jsonb) to jamia_authenticated;

create or replace function jamia.mark_notifications_read() returns void
language sql security definer set search_path = jamia as $$
  update jamia.notifications set read_at = now() where user_id = jamia_auth.uid() and read_at is null;
$$;

-- =====================================================================
-- Finance operations (security definer; every one checks permissions first)
-- =====================================================================
create or replace function jamia.record_donation(
  p_purpose_id uuid, p_amount_paise bigint, p_received_on date, p_method text,
  p_reference text default null, p_donor_name text default null, p_donor_contact text default null,
  p_anonymous boolean default true, p_receipt_path text default null
) returns uuid
language plpgsql security definer set search_path = jamia as $$
declare new_id uuid;
begin
  if not jamia.has_perm('donations', 'create') then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;
  if p_received_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'date cannot be in the future' using errcode = '22023';
  end if;
  insert into jamia.donations(purpose_id, amount_paise, received_on, method, reference, donor_name, donor_contact, anonymous, receipt_path, recorded_by)
  values (p_purpose_id, p_amount_paise, p_received_on, p_method, p_reference,
          case when p_anonymous then null else p_donor_name end,
          case when p_anonymous then null else p_donor_contact end,
          p_anonymous, p_receipt_path, jamia_auth.uid())
  returning id into new_id;
  perform jamia.notify_perm_holders('donations', 'approve', 'A donation is waiting for verification', '/admin/donations', jamia_auth.uid());
  return new_id;
end $$;

create or replace function jamia.record_expense(
  p_category text, p_description text, p_amount_paise bigint, p_spent_on date,
  p_method text default 'cash', p_receipt_path text default null
) returns uuid
language plpgsql security definer set search_path = jamia as $$
declare new_id uuid;
begin
  if not jamia.has_perm('expenses', 'create') then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;
  if p_spent_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'date cannot be in the future' using errcode = '22023';
  end if;
  insert into jamia.expenses(category, description, amount_paise, spent_on, method, receipt_path, recorded_by)
  values (p_category, p_description, p_amount_paise, p_spent_on, p_method, p_receipt_path, jamia_auth.uid())
  returning id into new_id;
  perform jamia.notify_perm_holders('expenses', 'approve', 'An expense is waiting for verification', '/admin/expenses', jamia_auth.uid());
  return new_id;
end $$;

-- Verify (four-eyes): a different person from the one who recorded it.
create or replace function jamia.verify_finance_record(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = jamia as $$
declare r record;
begin
  if p_kind not in ('donations', 'expenses') then raise exception 'invalid kind' using errcode = '22023'; end if;
  if not jamia.has_perm(p_kind, 'approve') then raise exception 'not authorised' using errcode = '42501'; end if;
  execute format('select recorded_by, verified_by, voided_at, superseded_by from jamia.%I where id = $1', p_kind) into r using p_id;
  if r is null then raise exception 'record not found' using errcode = '22023'; end if;
  if r.recorded_by = jamia_auth.uid() then raise exception 'you cannot verify a record you entered yourself' using errcode = '42501'; end if;
  if r.verified_by is not null then raise exception 'already verified' using errcode = '22023'; end if;
  if r.voided_at is not null or r.superseded_by is not null then raise exception 'record is no longer current' using errcode = '22023'; end if;
  execute format('update jamia.%I set verified_by = $2, verified_at = now() where id = $1', p_kind) using p_id, jamia_auth.uid();
  insert into jamia.audit_logs(actor, action, table_name, record_id) values (jamia_auth.uid(), 'VERIFY', p_kind, p_id::text);
end $$;

-- Correction: a NEW row replaces the old one; both stay in the ledger forever.
create or replace function jamia.correct_donation(
  p_id uuid, p_amount_paise bigint, p_received_on date, p_method text, p_reference text, p_reason text
) returns uuid language plpgsql security definer set search_path = jamia as $$
declare o jamia.donations; new_id uuid;
begin
  if not jamia.has_perm('donations', 'edit') then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then raise exception 'a correction reason is required' using errcode = '22023'; end if;
  select * into o from jamia.donations where id = p_id for update;
  if o.id is null then raise exception 'record not found' using errcode = '22023'; end if;
  if o.superseded_by is not null or o.voided_at is not null then raise exception 'record is no longer current' using errcode = '22023'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  insert into jamia.donations(purpose_id, amount_paise, received_on, method, reference, donor_name, donor_contact, anonymous,
                               receipt_path, recorded_by, correction_of, correction_reason)
  values (o.purpose_id, p_amount_paise, p_received_on, p_method, p_reference, o.donor_name, o.donor_contact, o.anonymous,
          o.receipt_path, jamia_auth.uid(), o.id, trim(p_reason))
  returning id into new_id;
  update jamia.donations set superseded_by = new_id where id = o.id;
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (jamia_auth.uid(), 'CORRECT', 'donations', o.id::text, jsonb_build_object('replacement', new_id, 'reason', trim(p_reason)));
  return new_id;
end $$;

create or replace function jamia.correct_expense(
  p_id uuid, p_category text, p_description text, p_amount_paise bigint, p_spent_on date, p_reason text
) returns uuid language plpgsql security definer set search_path = jamia as $$
declare o jamia.expenses; new_id uuid;
begin
  if not jamia.has_perm('expenses', 'edit') then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then raise exception 'a correction reason is required' using errcode = '22023'; end if;
  select * into o from jamia.expenses where id = p_id for update;
  if o.id is null then raise exception 'record not found' using errcode = '22023'; end if;
  if o.superseded_by is not null or o.voided_at is not null then raise exception 'record is no longer current' using errcode = '22023'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  insert into jamia.expenses(category, description, amount_paise, spent_on, method, receipt_path, recorded_by, correction_of, correction_reason)
  values (p_category, p_description, p_amount_paise, p_spent_on, o.method, o.receipt_path, jamia_auth.uid(), o.id, trim(p_reason))
  returning id into new_id;
  update jamia.expenses set superseded_by = new_id where id = o.id;
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (jamia_auth.uid(), 'CORRECT', 'expenses', o.id::text, jsonb_build_object('replacement', new_id, 'reason', trim(p_reason)));
  return new_id;
end $$;

create or replace function jamia.void_finance_record(p_kind text, p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = jamia as $$
declare r record;
begin
  if p_kind not in ('donations', 'expenses') then raise exception 'invalid kind' using errcode = '22023'; end if;
  if not jamia.has_perm(p_kind, 'edit') then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then raise exception 'a reason is required' using errcode = '22023'; end if;
  execute format('select voided_at, superseded_by from jamia.%I where id = $1', p_kind) into r using p_id;
  if r is null then raise exception 'record not found' using errcode = '22023'; end if;
  if r.voided_at is not null or r.superseded_by is not null then raise exception 'record is no longer current' using errcode = '22023'; end if;
  execute format('update jamia.%I set voided_at = now(), voided_by = $2, void_reason = $3 where id = $1', p_kind) using p_id, jamia_auth.uid(), trim(p_reason);
  insert into jamia.audit_logs(actor, action, table_name, record_id, changes)
  values (jamia_auth.uid(), 'VOID', p_kind, p_id::text, jsonb_build_object('reason', trim(p_reason)));
end $$;

-- Totals count ONLY verified, current (not corrected, not voided) records.
create or replace function jamia.finance_totals(p_from date, p_to date)
returns table (verified_donations_paise bigint, verified_expenses_paise bigint, donation_count bigint, expense_count bigint,
               unverified_donations bigint, unverified_expenses bigint)
language plpgsql stable security definer set search_path = jamia as $$
begin
  if not (jamia.has_perm('donations', 'view') or jamia.has_perm('expenses', 'view') or jamia.has_perm('reports', 'view')) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return query select
    coalesce((select sum(amount_paise) from jamia.donations d where d.received_on between p_from and p_to and d.verified_by is not null and d.superseded_by is null and d.voided_at is null), 0)::bigint,
    coalesce((select sum(amount_paise) from jamia.expenses e where e.spent_on between p_from and p_to and e.verified_by is not null and e.superseded_by is null and e.voided_at is null), 0)::bigint,
    (select count(*) from jamia.donations d where d.received_on between p_from and p_to and d.verified_by is not null and d.superseded_by is null and d.voided_at is null),
    (select count(*) from jamia.expenses e where e.spent_on between p_from and p_to and e.verified_by is not null and e.superseded_by is null and e.voided_at is null),
    (select count(*) from jamia.donations d where d.received_on between p_from and p_to and d.verified_by is null and d.superseded_by is null and d.voided_at is null),
    (select count(*) from jamia.expenses e where e.spent_on between p_from and p_to and e.verified_by is null and e.superseded_by is null and e.voided_at is null);
end $$;

create or replace function jamia.finance_monthly(p_year int)
returns table (month int, donations_paise bigint, expenses_paise bigint)
language plpgsql stable security definer set search_path = jamia as $$
begin
  if not (jamia.has_perm('donations', 'view') or jamia.has_perm('expenses', 'view') or jamia.has_perm('reports', 'view')) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return query
  select m::int,
    coalesce((select sum(amount_paise) from jamia.donations d where extract(year from d.received_on) = p_year and extract(month from d.received_on) = m
              and d.verified_by is not null and d.superseded_by is null and d.voided_at is null), 0)::bigint,
    coalesce((select sum(amount_paise) from jamia.expenses e where extract(year from e.spent_on) = p_year and extract(month from e.spent_on) = m
              and e.verified_by is not null and e.superseded_by is null and e.voided_at is null), 0)::bigint
  from generate_series(1, 12) m;
end $$;

create or replace function jamia.generate_financial_report(p_kind text, p_from date, p_to date, p_notes text default null)
returns uuid language plpgsql security definer set search_path = jamia as $$
declare new_id uuid; t record;
begin
  if not jamia.has_perm('reports', 'create') then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_to < p_from then raise exception 'invalid period' using errcode = '22023'; end if;
  select * into t from jamia.finance_totals(p_from, p_to);
  insert into jamia.financial_reports(kind, period_start, period_end, total_donations_paise, total_expenses_paise,
                                       donation_count, expense_count, breakdown, notes, created_by)
  values (p_kind, p_from, p_to, t.verified_donations_paise, t.verified_expenses_paise, t.donation_count, t.expense_count,
    jsonb_build_object(
      'donations_by_method', coalesce((select jsonb_object_agg(method, s) from (
        select method, sum(amount_paise) s from jamia.donations
        where received_on between p_from and p_to and verified_by is not null and superseded_by is null and voided_at is null group by method) x), '{}'::jsonb),
      'expenses_by_category', coalesce((select jsonb_object_agg(category, s) from (
        select category, sum(amount_paise) s from jamia.expenses
        where spent_on between p_from and p_to and verified_by is not null and superseded_by is null and voided_at is null group by category) y), '{}'::jsonb)
    ), p_notes, jamia_auth.uid())
  returning id into new_id;
  perform jamia.notify_perm_holders('reports', 'approve', 'A financial report is waiting for approval', '/admin/reports', jamia_auth.uid());
  return new_id;
end $$;

create or replace function jamia.approve_financial_report(p_id uuid)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  if not jamia.has_perm('reports', 'approve') then raise exception 'not authorised' using errcode = '42501'; end if;
  update jamia.financial_reports set status = 'approved', approved_by = jamia_auth.uid(), approved_at = now()
  where id = p_id and status = 'draft' and created_by <> jamia_auth.uid();
  if not found then raise exception 'report not found, already approved, or created by you' using errcode = '42501'; end if;
  insert into jamia.audit_logs(actor, action, table_name, record_id) values (jamia_auth.uid(), 'APPROVE', 'financial_reports', p_id::text);
end $$;

create or replace function jamia.publish_financial_report(p_id uuid)
returns void language plpgsql security definer set search_path = jamia as $$
begin
  if not jamia.has_perm('reports', 'publish') then raise exception 'not authorised' using errcode = '42501'; end if;
  update jamia.financial_reports set status = 'published', published_at = now() where id = p_id and status = 'approved';
  if not found then raise exception 'only approved reports can be published' using errcode = '22023'; end if;
  insert into jamia.audit_logs(actor, action, table_name, record_id) values (jamia_auth.uid(), 'PUBLISH', 'financial_reports', p_id::text);
end $$;

-- Public: totals of committee-published reports only (no donor data, no line items).
create or replace function jamia.public_financial_summary()
returns table (period_start date, period_end date, total_donations_paise bigint, total_expenses_paise bigint, published_at timestamptz)
language sql stable security definer set search_path = jamia as $$
  select r.period_start, r.period_end, r.total_donations_paise, r.total_expenses_paise, r.published_at
  from jamia.financial_reports r
  where r.status = 'published' and (select publish_financial_summary from jamia.mosque_settings where id = 1)
  order by r.period_start desc
  limit 24;
$$;
grant execute on function jamia.public_financial_summary() to jamia_anon, jamia_authenticated;

-- =====================================================================
-- Row Level Security
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['profiles','roles','permissions','role_permission_templates','user_roles','user_permissions',
    'login_attempts','mosque_settings','prayer_schedules','prayer_overrides','announcements','events','educational_programmes',
    'community_services','media_assets','committee_members','translations','content_pages','content_versions',
    'donation_purposes','verified_payment_details','donations','expenses','financial_reports',
    'notification_preferences','notifications','audit_logs']
  loop
    execute format('alter table jamia.%I enable row level security', t);
  end loop;
end $$;

-- identity: read own row; Super Admin reads all. All writes go through the admin_* functions.
create policy profiles_read on jamia.profiles for select to jamia_authenticated
  using (id = jamia_auth.uid() or jamia.is_super_admin());
create policy user_roles_read on jamia.user_roles for select to jamia_authenticated
  using (user_id = jamia_auth.uid() or jamia.is_super_admin());
create policy user_permissions_read on jamia.user_permissions for select to jamia_authenticated
  using (user_id = jamia_auth.uid() or jamia.is_super_admin());
create policy roles_read on jamia.roles for select to jamia_authenticated using (jamia.session_ok());
create policy permissions_read on jamia.permissions for select to jamia_authenticated using (jamia.session_ok());
create policy templates_read on jamia.role_permission_templates for select to jamia_authenticated using (jamia.is_super_admin());
-- login_attempts: no policies at all → service role only.

-- mosque settings: public read; column-level guards in guard_settings().
create policy settings_public_read on jamia.mosque_settings for select to jamia_anon, jamia_authenticated using (true);
create policy settings_update on jamia.mosque_settings for update to jamia_authenticated
  using (jamia.session_ok()) with check (jamia.session_ok());

-- Generic content policies: public sees published rows; staff with "view" see all;
-- create/edit/delete need the matching permission; publishing is checked by guard_publish().
create or replace function pg_temp.content_policies(p_table text, p_module text, p_public_using text)
returns void language plpgsql as $$
begin
  if p_public_using is not null then
    execute format('create policy %I on jamia.%I for select to jamia_anon, jamia_authenticated using (%s)', p_table || '_public', p_table, p_public_using);
  end if;
  execute format('create policy %I on jamia.%I for select to jamia_authenticated using (jamia.has_perm(%L, ''view''))', p_table || '_staff_read', p_table, p_module);
  execute format('create policy %I on jamia.%I for insert to jamia_authenticated with check (jamia.has_perm(%L, ''create''))', p_table || '_insert', p_table, p_module);
  execute format('create policy %I on jamia.%I for update to jamia_authenticated using (jamia.has_perm(%L, ''edit'')) with check (jamia.has_perm(%L, ''edit''))', p_table || '_update', p_table, p_module, p_module);
  execute format('create policy %I on jamia.%I for delete to jamia_authenticated using (jamia.has_perm(%L, ''delete''))', p_table || '_delete', p_table, p_module);
end $$;

select pg_temp.content_policies('prayer_schedules', 'prayers', 'status = ''published'' and (publish_at is null or publish_at <= now())');
select pg_temp.content_policies('prayer_overrides', 'prayers', 'status = ''published''');
select pg_temp.content_policies('events', 'events', 'status = ''published''');
select pg_temp.content_policies('educational_programmes', 'education', 'status = ''published''');
select pg_temp.content_policies('community_services', 'community', 'status = ''published''');
select pg_temp.content_policies('media_assets', 'gallery', 'status = ''published''');
select pg_temp.content_policies('content_pages', 'content', 'status = ''published''');
select pg_temp.content_policies('translations', 'translations', 'reviewed');
select pg_temp.content_policies('committee_members', 'committee', 'show_publicly and consent_to_publish');
select pg_temp.content_policies('donation_purposes', 'donations', 'status = ''published''');

-- announcements: module depends on the row's category (general → Editor, religious → Imam)
create policy announcements_public on jamia.announcements for select to jamia_anon, jamia_authenticated
  using (status = 'published' and published_at <= now() and (expires_at is null or expires_at > now()));
create policy announcements_staff_read on jamia.announcements for select to jamia_authenticated
  using (jamia.has_perm(case when category = 'religious' then 'religious_content' else 'announcements' end, 'view'));
create policy announcements_insert on jamia.announcements for insert to jamia_authenticated
  with check (jamia.has_perm(case when category = 'religious' then 'religious_content' else 'announcements' end, 'create'));
create policy announcements_update on jamia.announcements for update to jamia_authenticated
  using (jamia.has_perm(case when category = 'religious' then 'religious_content' else 'announcements' end, 'edit'))
  with check (jamia.has_perm(case when category = 'religious' then 'religious_content' else 'announcements' end, 'edit'));
create policy announcements_delete on jamia.announcements for delete to jamia_authenticated
  using (jamia.has_perm(case when category = 'religious' then 'religious_content' else 'announcements' end, 'delete'));

-- version history: readable with the owning module's view permission
create policy versions_read on jamia.content_versions for select to jamia_authenticated
  using (case table_name
           when 'content_pages' then jamia.has_perm('content', 'view')
           when 'events' then jamia.has_perm('events', 'view')
           else jamia.has_perm('announcements', 'view') or jamia.has_perm('religious_content', 'view')
         end);

-- payment details: public sees only the active, verified row
create policy pay_public_read on jamia.verified_payment_details for select to jamia_anon, jamia_authenticated
  using (is_active and verified_by is not null);
create policy pay_staff_read on jamia.verified_payment_details for select to jamia_authenticated
  using (jamia.has_perm('donations', 'view'));
create policy pay_insert on jamia.verified_payment_details for insert to jamia_authenticated
  with check (jamia.has_perm('donations', 'create') and submitted_by = jamia_auth.uid() and verified_by is null and not is_active);
create policy pay_update on jamia.verified_payment_details for update to jamia_authenticated
  using (jamia.has_perm('donations', 'approve')) with check (jamia.has_perm('donations', 'approve'));

-- donations / expenses / reports: read with permission, NEVER written directly
-- (only through record_*, verify_*, correct_*, void_* and *_financial_report functions).
create policy donations_read on jamia.donations for select to jamia_authenticated using (jamia.has_perm('donations', 'view'));
create policy expenses_read on jamia.expenses for select to jamia_authenticated using (jamia.has_perm('expenses', 'view'));
create policy reports_read on jamia.financial_reports for select to jamia_authenticated using (jamia.has_perm('reports', 'view'));
create policy reports_delete_draft on jamia.financial_reports for delete to jamia_authenticated
  using (status = 'draft' and jamia.has_perm('reports', 'create') and created_by = jamia_auth.uid());

-- personal
create policy np_own on jamia.notification_preferences for all to jamia_authenticated
  using (user_id = jamia_auth.uid() and jamia.session_ok()) with check (user_id = jamia_auth.uid() and jamia.session_ok());
create policy notifications_own on jamia.notifications for select to jamia_authenticated
  using (user_id = jamia_auth.uid());

-- audit log: Super Admin only (append-only; no write policies)
create policy audit_read on jamia.audit_logs for select to jamia_authenticated using (jamia.has_perm('audit_logs', 'view'));

-- =====================================================================
-- Storage
-- =====================================================================
insert into jamia_storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into jamia_storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance', 'finance', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy media_objects_public_read on jamia_storage.objects for select to jamia_anon, jamia_authenticated
  using (bucket_id = 'media' and exists (
    select 1 from jamia.media_assets m where m.storage_path = jamia_storage.objects.name and m.status = 'published'));
create policy media_objects_staff_read on jamia_storage.objects for select to jamia_authenticated
  using (bucket_id = 'media' and jamia.has_perm('gallery', 'view'));
create policy media_objects_upload on jamia_storage.objects for insert to jamia_authenticated
  with check (bucket_id = 'media' and jamia.has_perm('gallery', 'create'));
create policy media_objects_delete on jamia_storage.objects for delete to jamia_authenticated
  using (bucket_id = 'media' and jamia.has_perm('gallery', 'delete'));

-- receipts and invoices: finance staff only, never public, never deleted via the API
create policy finance_objects_read on jamia_storage.objects for select to jamia_authenticated
  using (bucket_id = 'finance' and (jamia.has_perm('donations', 'view') or jamia.has_perm('expenses', 'view')));
create policy finance_objects_upload on jamia_storage.objects for insert to jamia_authenticated
  with check (bucket_id = 'finance' and (jamia.has_perm('donations', 'create') or jamia.has_perm('expenses', 'create')));
