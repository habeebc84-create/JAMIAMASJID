-- Jamia Masjid Devapatla — initial schema
-- Postgres 15+ / Supabase. Run with `supabase db push` or paste into the SQL editor.
-- Every table has RLS enabled in 0002_rls.sql. Nothing here contains real content;
-- see supabase/seed.sql for the verified-only seed.

create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- identity & roles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  key text primary key check (key in ('super_admin','committee_member','imam','treasurer','content_editor')),
  label text not null,
  description text
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_key text not null references public.roles(key) on delete restrict,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role_key)
);
create index user_roles_role_idx on public.user_roles(role_key);

-- New auth users get a profile and NO role. Roles are granted only by a super admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, null) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role check used by every RLS policy. SECURITY DEFINER so it can read user_roles
-- without recursive policy evaluation; it only ever answers about auth.uid().
create or replace function public.has_role(required text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role_key = any(required)
  );
$$;
revoke all on function public.has_role(text[]) from public;
grant execute on function public.has_role(text[]) to authenticated, anon;

-- ---------- settings ----------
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

-- ---------- prayer times ----------
-- times jsonb shape: {"fajr":{"adhan":"05:05","jamaat":"05:30"}, ... "jumuah":{...}}; nulls = unconfirmed
create table public.prayer_schedules (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 120),
  valid_from date,
  valid_to date,
  is_ramadan boolean not null default false,
  includes_taraweeh boolean not null default false,
  taraweeh_time time,
  times jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published')),
  publish_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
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
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (date, prayer)
);

-- ---------- content ----------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null,
  body jsonb not null,
  priority text not null default 'normal' check (priority in ('normal','important','urgent')),
  attachment_path text,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  expires_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or published_at is null or expires_at > published_at)
);
create index announcements_public_idx on public.announcements(status, published_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null check (category in ('friday','education','ramadan','eid','community')),
  title jsonb not null,
  description jsonb not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (char_length(location) <= 200),
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_public_idx on public.events(status, starts_at);

create table public.educational_programmes (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('quran','islamic_studies','programmes','children','materials')),
  title jsonb not null,
  description jsonb not null,
  schedule text check (char_length(schedule) <= 200),
  material_path text,
  approved_by_religious_authority boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- religious content can only be published once the Imam/authority approved it
  check (status = 'draft' or approved_by_religious_authority)
);

create table public.community_services (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('welfare','charity','education_support','guidance','volunteer')),
  title jsonb not null,
  description jsonb not null,
  contact text check (char_length(contact) <= 200),
  confirmed_by_committee boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or confirmed_by_committee)
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text unique, -- object name in the private "media" bucket
  width int check (width > 0 and width <= 10000),
  height int check (height > 0 and height <= 10000),
  mime_type text check (mime_type in ('image/jpeg','image/png','image/webp','image/avif')),
  byte_size int check (byte_size > 0 and byte_size <= 5242880),
  alt_text text not null check (char_length(alt_text) between 5 and 300),
  caption text check (char_length(caption) <= 200),
  category text not null check (category in ('exterior','interior','architecture','community','ramadan','eid')),
  slot text check (slot in ('hero','hero-night','about-entrance','about-doorway','gallery')),
  credit text not null,
  credit_source text,
  permission_status text not null default 'required' check (permission_status in ('granted','requested','required')),
  permission_note text,
  status text not null default 'draft' check (status in ('draft','published')),
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- a photo can only go public once the photographer's permission is recorded
  check (status = 'draft' or (permission_status = 'granted' and storage_path is not null))
);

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

-- ---------- donations & finance ----------
create table public.donation_purposes (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null,
  description jsonb,
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Four-eyes rule: details are entered by one authorised person and verified by a different one.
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
  method text not null check (method in ('upi','cash','bank_transfer','other')),
  reference text check (char_length(reference) <= 120),
  donor_name text check (char_length(donor_name) <= 120),      -- optional, private
  donor_contact text check (char_length(donor_contact) <= 120), -- optional, private
  anonymous boolean not null default true,
  recorded_by uuid not null references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index donations_received_idx on public.donations(received_on);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (char_length(category) between 2 and 80),
  description text not null check (char_length(description) between 2 and 500),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  spent_on date not null,
  receipt_path text,
  recorded_by uuid not null references public.profiles(id) default auth.uid(),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index expenses_spent_idx on public.expenses(spent_on);

-- ---------- i18n, pages, notifications ----------
create table public.translations (
  id uuid primary key default gen_random_uuid(),
  locale text not null check (locale in ('en','te','ur','ar')),
  key text not null check (key ~ '^[a-zA-Z0-9_.]{1,120}$'),
  value text not null check (char_length(value) <= 4000),
  reviewed boolean not null default false,
  reviewed_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (locale, key)
);

create table public.content_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  locale text not null check (locale in ('en','te','ur','ar')),
  title text not null check (char_length(title) <= 200),
  body text not null check (char_length(body) <= 20000),
  status text not null default 'draft' check (status in ('draft','published')),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug, locale)
);

create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email_on_publish boolean not null default false,
  email_on_donation_record boolean not null default false,
  weekly_digest boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null check (action in ('INSERT','UPDATE','DELETE','LOGIN','EXPORT')),
  table_name text not null,
  record_id text,
  changes jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_table_idx on public.audit_logs(table_name, record_id);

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

-- ---------- audit trigger (privileged actions) ----------
-- Donor names/contacts are never copied into the audit log.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec jsonb;
  rid text;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  rid := rec->>'id';
  if tg_table_name = 'donations' then
    rec := rec - 'donor_name' - 'donor_contact';
  end if;
  if tg_table_name = 'user_roles' then
    rid := (rec->>'user_id') || ':' || (rec->>'role_key');
  end if;
  insert into public.audit_logs(actor, action, table_name, record_id, changes)
  values (auth.uid(), tg_op, tg_table_name, rid, rec);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['user_roles','mosque_settings','prayer_schedules','prayer_overrides','announcements','events',
    'educational_programmes','community_services','media_assets','committee_members','donation_purposes',
    'verified_payment_details','donations','expenses','translations','content_pages']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t, t);
  end loop;
end $$;

-- ---------- transactional finance operations ----------
-- Runs as the caller (RLS applies), inside one transaction; validates before writing.
create or replace function public.record_donation(
  p_purpose_id uuid, p_amount_paise bigint, p_received_on date, p_method text,
  p_reference text default null, p_donor_name text default null, p_donor_contact text default null,
  p_anonymous boolean default true
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare new_id uuid;
begin
  if not public.has_role(array['super_admin','treasurer']) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;
  if p_received_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'date cannot be in the future' using errcode = '22023';
  end if;
  insert into public.donations(purpose_id, amount_paise, received_on, method, reference, donor_name, donor_contact, anonymous)
  values (p_purpose_id, p_amount_paise, p_received_on, p_method, p_reference, p_donor_name, p_donor_contact, p_anonymous)
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.record_expense(
  p_category text, p_description text, p_amount_paise bigint, p_spent_on date, p_receipt_path text default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare new_id uuid;
begin
  if not public.has_role(array['super_admin','treasurer']) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;
  insert into public.expenses(category, description, amount_paise, spent_on, receipt_path)
  values (p_category, p_description, p_amount_paise, p_spent_on, p_receipt_path)
  returning id into new_id;
  return new_id;
end $$;

-- Public summary: aggregates only, and only when the committee has switched publishing on.
create or replace function public.public_financial_summary(p_from date, p_to date)
returns table(total_donations_paise bigint, total_expenses_paise bigint)
language sql stable security definer set search_path = public as $$
  select
    coalesce((select sum(amount_paise) from public.donations where received_on between p_from and p_to), 0)::bigint,
    coalesce((select sum(amount_paise) from public.expenses where spent_on between p_from and p_to), 0)::bigint
  where (select publish_financial_summary from public.mosque_settings where id = 1);
$$;
grant execute on function public.public_financial_summary(date, date) to anon, authenticated;
