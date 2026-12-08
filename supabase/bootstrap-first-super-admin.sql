-- =====================================================================
-- FIRST SUPER ADMIN — browser-only alternative to scripts/provision-super-admin.mjs
-- =====================================================================
-- Use this when you cannot run the Node script. No password ever appears in
-- this file, in git or in chat: you type it only into Supabase's own form.
--
-- 1. Supabase Dashboard → Authentication → Users → "Add user" → "Create new user":
--      Email:    <username>@staff.jamia-masjid.invalid
--                (the same domain as ADMIN_AUTH_EMAIL_DOMAIN; e.g. admin@staff.jamia-masjid.invalid)
--      Password: a temporary password (12+ characters, upper + lower case and a number)
--      Tick "Auto Confirm User".
-- 2. SQL Editor → paste this file → change the two values below → Run.
-- 3. Sign in at /admin/login with the USERNAME (not the e-mail) and the temporary
--    password. You must then change the password and set up two-step verification.
--
-- It refuses to run if a Super Admin already exists. After that, create every
-- other account from Admin → Users & Roles.
-- =====================================================================
do $$
declare
  v_username  text := 'admin';            -- ← change: 3–32 lowercase letters, numbers, . _ -
  v_full_name text := 'Masjid Administrator'; -- ← change: the person's full name
  v_domain    text := 'staff.jamia-masjid.invalid';
  v_id uuid;
begin
  v_username := lower(trim(v_username));
  if exists (select 1 from public.user_roles where role_key = 'super_admin') then
    raise exception 'A Super Admin already exists. Create further accounts from /admin/users.';
  end if;
  select id into v_id from auth.users where lower(email) = v_username || '@' || v_domain;
  if v_id is null then
    raise exception 'No auth user %@% found. Create it first in Authentication → Users → Add user.', v_username, v_domain;
  end if;
  -- mark as provisioned (what the Node script sets through the service role)
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
         || jsonb_build_object('jm_provisioned', true, 'username', v_username, 'full_name', v_full_name)
   where id = v_id;
  insert into public.profiles (id, username, full_name, auth_email, must_change_password, mfa_required)
  values (v_id, v_username, v_full_name, v_username || '@' || v_domain, true, true)
  on conflict (id) do update set must_change_password = true, mfa_required = true;
  insert into public.user_roles (user_id, role_key) values (v_id, 'super_admin');
  insert into public.audit_logs (actor, action, table_name, record_id, changes)
  values (null, 'USER_CREATED', 'profiles', v_id::text,
          jsonb_build_object('username', v_username, 'designation', 'super_admin', 'via', 'bootstrap-first-super-admin.sql'));
  raise notice 'Super Admin "%" ready. Sign in at /admin/login, change the password, then set up two-step verification.', v_username;
end $$;
