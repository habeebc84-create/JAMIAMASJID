-- Jamia Masjid Devapatla — schema (tables, constraints, indexes, triggers).
-- Postgres 15+ / Supabase. Apply in order: 0001_schema.sql, 0002_security.sql, then seed.sql.
-- Row Level Security and every permission check live in 0002_security.sql.
-- Nothing here contains real content; seed.sql holds verified-only reference rows.

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- =====================================================================
-- Identity, designations and permissions
-- =====================================================================

-- One row per administrator. Created ONLY for auth users provisioned by the
-- Super Admin (service role sets app_metadata.jm_provisioned = true).
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{1,30}[a-z0-9]$'),
  full_name text not null check (char_length(full_name) between 2 and 120),
  -- server-managed identity mapping: username -> internal Supabase Auth email
  auth_email text not null unique check (auth_email ~* '^[^@\s]+@[^@\s]+$'),
  status text not null default 'active' check (status in ('active', 'suspended')),
  must_change_password boolean not null default true,
  mfa_required boolean not null default false,
  sessions_revoked_at timestamptz,
  last_login_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_status_idx on public.profiles(status);

-- Designations are permission TEMPLATES (see role_permission_templates).
create table public.roles (
  key text primary key check (key in ('super_admin', 'imam', 'treasurer', 'editor')),
  label text not null,
  description text
);

-- Catalogue of every module × action. super_admin_only rows can never be granted.
create table public.permissions (
  module text not null check (module ~ '^[a-z_]{2,40}$'),
  action text not null check (action in ('view', 'create', 'edit', 'delete', 'approve', 'publish', 'export')),
  super_admin_only boolean not null default false,
  description text,
  primary key (module, action)
);

create table public.role_permission_templates (
  role_key text not null references public.roles(key) on delete cascade,
  module text not null,
  action text not null,
  primary key (role_key, module, action),
  foreign key (module, action) references public.permissions(module, action) on delete cascade
);

-- Exactly one designation per administrator.
create table public.user_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role_key text not null references public.roles(key) on delete restrict,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now()
);
create index user_roles_role_idx on public.user_roles(role_key);

-- Individual permissions actually in force for a (non-super-admin) user.
create table public.user_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  module text not null,
  action text not null,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, module, action),
  foreign key (module, action) references public.permissions(module, action) on delete cascade
);
create index user_permissions_user_idx on public.user_permissions(user_id);

-- Database-backed login rate limiting (service role only; works across serverless instances).
create table public.login_attempts (
  key text primary key check (char_length(key) <= 200),
  window_start timestamptz not null default now(),
  attempts int not null default 0 check (attempts >= 0)
);

-- =====================================================================
-- Masjid settings
-- =====================================================================
create table public.mosque_settings (
  id smallint primary key default 1 check (id = 1), -- single row
  ramadan_mode boolean not null default false,
  donations_enabled boolean not null default false,
  publish_financial_summary boolean not null default false,
  contact_phone text check (contact_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  contact_email text check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  visitor_info jsonb,
  accessibility_info jsonb,
  history_text jsonb,
  prayer_times_updated_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- Prayer times (Imam)
-- =====================================================================
-- times jsonb: {"fajr":{"adhan":"05:05","jamaat":"05:30"}, ..., "jumuah":{...},
--               "sehri":{"adhan":"04:40"}, "iftar":{"adhan":"18:05"}}; null = unconfirmed
create table public.prayer_schedules (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 120),
  valid_from date,
  valid_to date,
  is_ramadan boolean not null default false,
  includes_taraweeh boolean not null default false,
  taraweeh_time time,
  times jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  publish_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from),
  check (status = 'draft' or approved_by is not null)
);
create index prayer_schedules_status_idx on public.prayer_schedules(status, valid_from, valid_to);

create table public.prayer_overrides (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  prayer text not null check (prayer in ('fajr','dhuhr','asr','maghrib','isha','jumuah','sehri','iftar','taraweeh')),
  adhan time,
  jamaat time,
  note text check (char_length(note) <= 300),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (date, prayer)
);

-- =====================================================================
-- Content (Editor / Imam)
-- =====================================================================
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  -- 'religious' announcements belong to the Imam's Religious Content module
  category text not null default 'general' check (category in ('general', 'religious')),
  title jsonb not null,
  body jsonb not null,
  priority text not null default 'normal' check (priority in ('normal', 'important', 'urgent')),
  attachment_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  expires_at timestamptz,
  version int not null default 1,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or published_at is null or expires_at > published_at)
);
create index announcements_public_idx on public.announcements(status, published_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null check (category in ('friday', 'education', 'ramadan', 'eid', 'community')),
  title jsonb not null,
  description jsonb not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (char_length(location) <= 200),
  status text not null default 'draft' check (status in ('draft', 'published')),
  version int not null default 1,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_public_idx on public.events(status, starts_at);

create table public.educational_programmes (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('quran', 'islamic_studies', 'programmes', 'children', 'materials')),
  title jsonb not null,
  description jsonb not null,
  schedule text check (char_length(schedule) <= 200),
  material_path text,
  approved_by_religious_authority boolean not null default false,
  approved_by uuid references public.profiles(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or approved_by_religious_authority)
);

create table public.community_services (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('welfare', 'charity', 'education_support', 'guidance', 'volunteer')),
  title jsonb not null,
  description jsonb not null,
  contact text check (char_length(contact) <= 200),
  confirmed_by_committee boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or confirmed_by_committee)
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text unique, -- object name in the "media" bucket
  width int check (width > 0 and width <= 10000),
  height int check (height > 0 and height <= 10000),
  mime_type text check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  byte_size int check (byte_size > 0 and byte_size <= 5242880),
  alt_text text not null check (char_length(alt_text) between 5 and 300),
  caption text check (char_length(caption) <= 200),
  category text not null check (category in ('exterior', 'interior', 'architecture', 'community', 'ramadan', 'eid')),
  -- layout slot = cover-image selection for that place on the site
  slot text check (slot in ('hero', 'hero-night', 'about-entrance', 'about-doorway', 'gallery')),
  sort_order int not null default 0,
  credit text not null check (char_length(credit) between 2 and 160),
  credit_source text check (char_length(credit_source) <= 160),
  -- publication permission record
  permission_status text not null default 'required' check (permission_status in ('granted', 'requested', 'required')),
  permission_note text check (char_length(permission_note) <= 500),
  permission_recorded_by uuid references public.profiles(id) on delete set null,
  permission_recorded_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published')),
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- a photo can only go public once the photographer's permission is recorded
  check (status = 'draft' or (permission_status = 'granted' and storage_path is not null))
);
create index media_assets_order_idx on public.media_assets(status, sort_order);
-- one published cover per slot (except the free 'gallery' slot)
create unique index media_one_cover_per_slot on public.media_assets(slot)
  where status = 'published' and slot is not null and slot <> 'gallery';

create table public.committee_members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  position text not null check (char_length(position) between 2 and 120),
  phone text check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  show_publicly boolean not null default false,
  consent_to_publish boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not show_publicly or consent_to_publish)
);

create table public.translations (
  id uuid primary key default gen_random_uuid(),
  locale text not null check (locale in ('en', 'te', 'ur', 'ar')),
  key text not null check (key ~ '^[a-zA-Z0-9_.]{1,120}$'),
  value text not null check (char_length(value) <= 4000),
  reviewed boolean not null default false,
  reviewed_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (locale, key)
);

-- Pages, homepage/about blocks, banners and per-page SEO settings, per language.
create table public.content_pages (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'page' check (kind in ('page', 'home', 'about', 'banner', 'seo')),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  locale text not null check (locale in ('en', 'te', 'ur', 'ar')),
  title text not null check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 20000),
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  status text not null default 'draft' check (status in ('draft', 'published')),
  version int not null default 1,
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, slug, locale)
);

-- Version history for editable content (written by trigger, never by the API).
create table public.content_versions (
  id bigint generated always as identity primary key,
  table_name text not null check (table_name in ('content_pages', 'announcements', 'events')),
  record_id uuid not null,
  version int not null,
  snapshot jsonb not null,
  changed_by uuid,
  created_at timestamptz not null default now(),
  unique (table_name, record_id, version)
);
create index content_versions_record_idx on public.content_versions(table_name, record_id, version desc);

-- =====================================================================
-- Finance (Treasurer) — append-only, corrections are new rows
-- =====================================================================
create table public.donation_purposes (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null,
  description jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Four-eyes rule: details are entered by one person and verified by a different one.
create table public.verified_payment_details (
  id uuid primary key default gen_random_uuid(),
  account_name text not null check (char_length(account_name) between 2 and 120),
  upi_id text not null check (upi_id ~ '^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$'),
  qr_storage_path text,
  bank_details text check (char_length(bank_details) <= 500),
  is_active boolean not null default false,
  submitted_by uuid not null references public.profiles(id) default auth.uid(),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (verified_by is null or verified_by <> submitted_by),
  check ((verified_by is null) = (verified_at is null)),
  check (not is_active or verified_by is not null)
);
create unique index one_active_payment on public.verified_payment_details(is_active) where is_active;

create table public.donations (
  id uuid primary key default gen_random_uuid(),
  purpose_id uuid references public.donation_purposes(id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  received_on date not null,
  method text not null check (method in ('upi', 'cash', 'bank_transfer', 'other')),
  reference text check (char_length(reference) <= 120),
  donor_name text check (char_length(donor_name) <= 120),      -- optional, private
  donor_contact text check (char_length(donor_contact) <= 120), -- optional, private
  anonymous boolean not null default true,
  receipt_path text,                                            -- private "finance" bucket
  recorded_by uuid not null references public.profiles(id) default auth.uid(),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  correction_of uuid references public.donations(id),
  correction_reason text check (char_length(correction_reason) <= 500),
  superseded_by uuid references public.donations(id),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text check (char_length(void_reason) <= 500),
  created_at timestamptz not null default now(),
  check (verified_by is null or verified_by <> recorded_by),
  check ((verified_by is null) = (verified_at is null)),
  check (correction_of is null or correction_reason is not null),
  check ((voided_at is null) = (void_reason is null))
);
create index donations_received_idx on public.donations(received_on);
create unique index donations_one_correction on public.donations(correction_of) where correction_of is not null;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (char_length(category) between 2 and 80),
  description text not null check (char_length(description) between 2 and 500),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  spent_on date not null,
  method text not null default 'cash' check (method in ('upi', 'cash', 'bank_transfer', 'other')),
  receipt_path text,                                            -- invoice / receipt, private bucket
  recorded_by uuid not null references public.profiles(id) default auth.uid(),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  correction_of uuid references public.expenses(id),
  correction_reason text check (char_length(correction_reason) <= 500),
  superseded_by uuid references public.expenses(id),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text check (char_length(void_reason) <= 500),
  created_at timestamptz not null default now(),
  check (verified_by is null or verified_by <> recorded_by),
  check ((verified_by is null) = (verified_at is null)),
  check (correction_of is null or correction_reason is not null),
  check ((voided_at is null) = (void_reason is null))
);
create index expenses_spent_idx on public.expenses(spent_on);
create unique index expenses_one_correction on public.expenses(correction_of) where correction_of is not null;

-- Snapshots of verified totals for a period. Approved by a second person before publishing.
create table public.financial_reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('monthly', 'yearly', 'custom')),
  period_start date not null,
  period_end date not null,
  total_donations_paise bigint not null check (total_donations_paise >= 0),
  total_expenses_paise bigint not null check (total_expenses_paise >= 0),
  donation_count int not null check (donation_count >= 0),
  expense_count int not null check (expense_count >= 0),
  breakdown jsonb not null default '{}'::jsonb, -- per-category totals, never donor data
  status text not null default 'draft' check (status in ('draft', 'approved', 'published')),
  notes text check (char_length(notes) <= 1000),
  created_by uuid not null references public.profiles(id) default auth.uid(),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (approved_by is null or approved_by <> created_by),
  check (status = 'draft' or approved_by is not null),
  check (status <> 'published' or published_at is not null)
);
create index financial_reports_period_idx on public.financial_reports(period_start desc);

-- =====================================================================
-- Notifications and audit
-- =====================================================================
create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email_on_publish boolean not null default false,
  email_on_donation_record boolean not null default false,
  weekly_digest boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) <= 160),
  body text check (char_length(body) <= 500),
  link text check (link ~ '^/admin(/[a-z0-9/_-]*)?$'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, read_at, created_at desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null check (action in (
    'INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'EXPORT',
    'PASSWORD_CHANGE', 'PASSWORD_RESET', 'MFA', 'SUSPEND', 'REACTIVATE', 'SESSIONS_REVOKED',
    'PERMISSIONS_SET', 'DESIGNATION_SET', 'USER_CREATED', 'VERIFY', 'CORRECT', 'VOID', 'APPROVE', 'PUBLISH'
  )),
  table_name text not null check (char_length(table_name) <= 60),
  record_id text,
  changes jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_table_idx on public.audit_logs(table_name, record_id);
create index audit_logs_actor_idx on public.audit_logs(actor, created_at desc);

-- ---------- updated_at triggers ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','mosque_settings','prayer_schedules','prayer_overrides','announcements','events',
    'educational_programmes','community_services','media_assets','committee_members','donation_purposes',
    'verified_payment_details','translations','content_pages','notification_preferences']
  loop
    execute format('create trigger %I_updated before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------- version history ----------
create or replace function public.track_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if to_jsonb(new) - 'updated_at' - 'version' = to_jsonb(old) - 'updated_at' - 'version' then
      return new; -- nothing changed
    end if;
    new.version := old.version + 1;
  end if;
  insert into public.content_versions(table_name, record_id, version, snapshot, changed_by)
  values (tg_table_name, new.id, new.version, to_jsonb(new) - 'version', auth.uid());
  return new;
end $$;
-- BEFORE trigger so the bumped version is stored with the row
create trigger content_pages_version before insert or update on public.content_pages
  for each row execute function public.track_version();
create trigger announcements_version before insert or update on public.announcements
  for each row execute function public.track_version();
create trigger events_version before insert or update on public.events
  for each row execute function public.track_version();

-- ---------- audit trigger ----------
-- Donor names/contacts and auth emails are never copied into the audit log.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec jsonb;
  rid text;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  rid := coalesce(rec->>'id', rec->>'user_id');
  if tg_table_name = 'donations' then
    rec := rec - 'donor_name' - 'donor_contact';
  elsif tg_table_name = 'profiles' then
    rec := rec - 'auth_email';
  elsif tg_table_name = 'user_permissions' then
    rid := (rec->>'user_id') || ':' || (rec->>'module') || ':' || (rec->>'action');
  end if;
  insert into public.audit_logs(actor, action, table_name, record_id, changes)
  values (auth.uid(), tg_op, tg_table_name, rid, rec);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','user_roles','user_permissions','mosque_settings','prayer_schedules','prayer_overrides',
    'announcements','events','educational_programmes','community_services','media_assets','committee_members',
    'donation_purposes','verified_payment_details','donations','expenses','financial_reports','translations','content_pages']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t, t);
  end loop;
end $$;

-- ---------- finance immutability ----------
-- Financial rows can never be deleted, and once written only these columns may
-- change, each exactly once: verification, supersession by a correction, voiding.
create or replace function public.guard_finance_row() returns trigger
language plpgsql as $$
declare
  before_row jsonb;
  after_row jsonb;
begin
  if tg_op = 'DELETE' then
    raise exception 'financial records cannot be deleted; record a correction instead' using errcode = '42501';
  end if;
  before_row := to_jsonb(old) - 'verified_by' - 'verified_at' - 'superseded_by' - 'voided_at' - 'voided_by' - 'void_reason';
  after_row := to_jsonb(new) - 'verified_by' - 'verified_at' - 'superseded_by' - 'voided_at' - 'voided_by' - 'void_reason';
  if before_row <> after_row then
    raise exception 'financial records are immutable; record a correction instead' using errcode = '42501';
  end if;
  if old.verified_by is not null and new.verified_by is distinct from old.verified_by then
    raise exception 'verification cannot be changed' using errcode = '42501';
  end if;
  if old.superseded_by is not null and new.superseded_by is distinct from old.superseded_by then
    raise exception 'correction link cannot be changed' using errcode = '42501';
  end if;
  if old.voided_at is not null and (new.voided_at is distinct from old.voided_at or new.void_reason is distinct from old.void_reason) then
    raise exception 'void cannot be undone' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger donations_immutable before update or delete on public.donations
  for each row execute function public.guard_finance_row();
create trigger expenses_immutable before update or delete on public.expenses
  for each row execute function public.guard_finance_row();

create or replace function public.guard_report_row() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'approved reports cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if (to_jsonb(new) - 'status' - 'approved_by' - 'approved_at' - 'published_at' - 'notes')
     <> (to_jsonb(old) - 'status' - 'approved_by' - 'approved_at' - 'published_at' - 'notes') then
    raise exception 'report totals are a snapshot and cannot be edited; create a new report' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger financial_reports_immutable before update or delete on public.financial_reports
  for each row execute function public.guard_report_row();
