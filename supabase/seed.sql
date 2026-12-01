-- Verified-only seed. Contains NO prayer times, events, people, phone numbers,
-- payment details or accounts. Keep the catalogue in sync with src/lib/permissions.ts
-- (tests/db/rls.test.ts fails if they drift).

insert into public.roles (key, label, description) values
  ('super_admin', 'Super Admin', 'Full access. Creates accounts and grants permissions. Only role that can see users, permissions, security and audit logs.'),
  ('imam', 'Imam', 'Template: prayer timings, religious content and Islamic education.'),
  ('treasurer', 'Treasurer', 'Template: donations, expenses and financial reports.'),
  ('editor', 'Editor', 'Template: gallery, website content, announcements, events and translations.')
on conflict (key) do update set label = excluded.label, description = excluded.description;

-- module × action catalogue
insert into public.permissions (module, action, super_admin_only)
select m.module, a.action, m.module in ('users', 'permissions', 'security', 'audit_logs')
from (values
  ('overview',          array['view']),
  ('prayers',           array['view','create','edit','delete','approve','publish','export']),
  ('religious_content', array['view','create','edit','delete','approve','publish']),
  ('education',         array['view','create','edit','delete','approve','publish']),
  ('announcements',     array['view','create','edit','delete','publish']),
  ('events',            array['view','create','edit','delete','publish']),
  ('gallery',           array['view','create','edit','delete','approve','publish']),
  ('content',           array['view','create','edit','delete','publish']),
  ('translations',      array['view','create','edit','delete','approve','publish']),
  ('community',         array['view','create','edit','delete','approve','publish']),
  ('committee',         array['view','create','edit','delete','publish']),
  ('donations',         array['view','create','edit','approve','export']),
  ('expenses',          array['view','create','edit','approve','export']),
  ('reports',           array['view','create','approve','publish','export']),
  ('notifications',     array['view','edit']),
  ('users',             array['view','create','edit','delete']),
  ('permissions',       array['view','edit']),
  ('security',          array['view','edit']),
  ('audit_logs',        array['view','export'])
) as m(module, actions)
cross join lateral unnest(m.actions) as a(action)
on conflict (module, action) do update set super_admin_only = excluded.super_admin_only;

-- designation templates (default access matrix from the specification)
delete from public.role_permission_templates;
insert into public.role_permission_templates (role_key, module, action)
select 'super_admin', module, action from public.permissions;

insert into public.role_permission_templates (role_key, module, action)
select t.role_key, p.module, p.action
from (values
  ('imam',      array['overview','prayers','religious_content','education','notifications']),
  ('treasurer', array['overview','donations','expenses','reports','notifications']),
  ('editor',    array['overview','gallery','content','announcements','events','translations','notifications'])
) as t(role_key, modules)
join public.permissions p on p.module = any(t.modules)
-- four-eyes: a Treasurer cannot publish financial reports by default
where not (t.role_key = 'treasurer' and p.module = 'reports' and p.action = 'publish');

insert into public.mosque_settings (id, ramadan_mode, donations_enabled, publish_financial_summary)
values (1, false, false, false)
on conflict (id) do nothing;

-- The first Super Admin is created with scripts/provision-super-admin.mjs (reads env vars,
-- never hardcodes credentials). Public sign-up must be DISABLED in Supabase Auth settings.
