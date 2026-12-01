-- Row Level Security. Every table is locked by default; access is granted explicitly.
-- Public (anon) can read only published, current, committee-approved rows.

alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.user_roles enable row level security;
alter table public.mosque_settings enable row level security;
alter table public.prayer_schedules enable row level security;
alter table public.prayer_overrides enable row level security;
alter table public.announcements enable row level security;
alter table public.events enable row level security;
alter table public.educational_programmes enable row level security;
alter table public.community_services enable row level security;
alter table public.media_assets enable row level security;
alter table public.committee_members enable row level security;
alter table public.donation_purposes enable row level security;
alter table public.verified_payment_details enable row level security;
alter table public.donations enable row level security;
alter table public.expenses enable row level security;
alter table public.translations enable row level security;
alter table public.content_pages enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.audit_logs enable row level security;

-- Role groups (kept in sync with src/lib/rbac.ts)
-- staff     : any of the 5 roles
-- content   : super_admin, committee_member, content_editor
-- prayer    : super_admin, committee_member, imam
-- religious : super_admin, imam, content_editor
-- finance   : super_admin, treasurer

-- profiles: a user sees/edits only their own; super admins see all
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(array['super_admin']));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- roles: readable by staff, never writable from the API
create policy roles_staff_read on public.roles for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));

-- user_roles: users can read their own roles; only super admins grant/revoke.
-- No-one can grant a role to themselves (prevents self-escalation even for a compromised super admin session).
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(array['super_admin']));
create policy user_roles_grant on public.user_roles for insert to authenticated
  with check (public.has_role(array['super_admin']) and user_id <> auth.uid());
create policy user_roles_revoke on public.user_roles for delete to authenticated
  using (public.has_role(array['super_admin']) and user_id <> auth.uid());

-- mosque_settings
create policy settings_public_read on public.mosque_settings for select to anon, authenticated using (true);
create policy settings_admin_write on public.mosque_settings for update to authenticated
  using (public.has_role(array['super_admin','committee_member']))
  with check (public.has_role(array['super_admin','committee_member']));
create policy settings_admin_insert on public.mosque_settings for insert to authenticated
  with check (public.has_role(array['super_admin']));
-- the contact phone/email are public by design (only entered once verified); visitor-sensitive data is not stored here.

-- prayer schedules / overrides
create policy prayer_public_read on public.prayer_schedules for select to anon, authenticated
  using (status = 'published' and (publish_at is null or publish_at <= now()));
create policy prayer_staff_read on public.prayer_schedules for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy prayer_write on public.prayer_schedules for all to authenticated
  using (public.has_role(array['super_admin','committee_member','imam']))
  with check (public.has_role(array['super_admin','committee_member','imam']));

create policy override_public_read on public.prayer_overrides for select to anon, authenticated
  using (status = 'published');
create policy override_staff_read on public.prayer_overrides for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy override_write on public.prayer_overrides for all to authenticated
  using (public.has_role(array['super_admin','committee_member','imam']))
  with check (public.has_role(array['super_admin','committee_member','imam']));

-- announcements
create policy ann_public_read on public.announcements for select to anon, authenticated
  using (status = 'published' and published_at <= now() and (expires_at is null or expires_at > now()));
create policy ann_staff_read on public.announcements for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy ann_write on public.announcements for all to authenticated
  using (public.has_role(array['super_admin','committee_member','content_editor']))
  with check (public.has_role(array['super_admin','committee_member','content_editor']));

-- events
create policy events_public_read on public.events for select to anon, authenticated using (status = 'published');
create policy events_staff_read on public.events for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy events_write on public.events for all to authenticated
  using (public.has_role(array['super_admin','committee_member','content_editor']))
  with check (public.has_role(array['super_admin','committee_member','content_editor']));

-- education (religious content): editors draft, only imam/super_admin can approve (trigger below)
create policy edu_public_read on public.educational_programmes for select to anon, authenticated using (status = 'published');
create policy edu_staff_read on public.educational_programmes for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy edu_write on public.educational_programmes for all to authenticated
  using (public.has_role(array['super_admin','imam','content_editor']))
  with check (public.has_role(array['super_admin','imam','content_editor']));

create or replace function public.guard_religious_approval() returns trigger
language plpgsql as $$
begin
  if new.approved_by_religious_authority
     and (tg_op = 'INSERT' or not old.approved_by_religious_authority)
     and not public.has_role(array['super_admin','imam']) then
    raise exception 'only the Imam or a super administrator can approve religious content' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger edu_guard before insert or update on public.educational_programmes
  for each row execute function public.guard_religious_approval();

-- community services: committee confirmation required to publish (check constraint) and only committee can confirm
create policy svc_public_read on public.community_services for select to anon, authenticated using (status = 'published');
create policy svc_staff_read on public.community_services for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy svc_write on public.community_services for all to authenticated
  using (public.has_role(array['super_admin','committee_member','content_editor']))
  with check (public.has_role(array['super_admin','committee_member','content_editor']));

create or replace function public.guard_committee_confirmation() returns trigger
language plpgsql as $$
begin
  if new.confirmed_by_committee
     and (tg_op = 'INSERT' or not old.confirmed_by_committee)
     and not public.has_role(array['super_admin','committee_member']) then
    raise exception 'only the committee can confirm a service' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger svc_guard before insert or update on public.community_services
  for each row execute function public.guard_committee_confirmation();

-- media
create policy media_public_read on public.media_assets for select to anon, authenticated using (status = 'published');
create policy media_staff_read on public.media_assets for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy media_write on public.media_assets for all to authenticated
  using (public.has_role(array['super_admin','committee_member','content_editor']))
  with check (public.has_role(array['super_admin','committee_member','content_editor']));

-- committee members: public sees only consenting, flagged rows — and never the phone unless show_publicly
create policy committee_public_read on public.committee_members for select to anon, authenticated
  using (show_publicly and consent_to_publish);
create policy committee_staff_read on public.committee_members for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy committee_write on public.committee_members for all to authenticated
  using (public.has_role(array['super_admin','committee_member']))
  with check (public.has_role(array['super_admin','committee_member']));

-- donation purposes
create policy purpose_public_read on public.donation_purposes for select to anon, authenticated using (status = 'published');
create policy purpose_staff_read on public.donation_purposes for select to authenticated
  using (public.has_role(array['super_admin','committee_member','treasurer']));
create policy purpose_write on public.donation_purposes for all to authenticated
  using (public.has_role(array['super_admin','treasurer']))
  with check (public.has_role(array['super_admin','treasurer']));

-- verified payment details: public sees only the active, verified row
create policy pay_public_read on public.verified_payment_details for select to anon, authenticated
  using (is_active and verified_by is not null);
create policy pay_staff_read on public.verified_payment_details for select to authenticated
  using (public.has_role(array['super_admin','treasurer','committee_member']));
create policy pay_insert on public.verified_payment_details for insert to authenticated
  with check (public.has_role(array['super_admin','treasurer']) and submitted_by = auth.uid() and verified_by is null and not is_active);
create policy pay_update on public.verified_payment_details for update to authenticated
  using (public.has_role(array['super_admin','treasurer']))
  with check (public.has_role(array['super_admin','treasurer']) and (verified_by is null or verified_by = auth.uid()));
create policy pay_delete on public.verified_payment_details for delete to authenticated
  using (public.has_role(array['super_admin']));

-- donations & expenses: finance roles only; never public. Inserts go through record_donation/record_expense.
create policy don_read on public.donations for select to authenticated using (public.has_role(array['super_admin','treasurer']));
create policy don_insert on public.donations for insert to authenticated
  with check (public.has_role(array['super_admin','treasurer']) and recorded_by = auth.uid());
-- financial records are append-only: no update/delete policies (corrections are new entries).

create policy exp_read on public.expenses for select to authenticated
  using (public.has_role(array['super_admin','treasurer','committee_member']));
create policy exp_insert on public.expenses for insert to authenticated
  with check (public.has_role(array['super_admin','treasurer']) and recorded_by = auth.uid());
create policy exp_approve on public.expenses for update to authenticated
  using (public.has_role(array['super_admin','committee_member']) and recorded_by <> auth.uid())
  with check (approved_by = auth.uid());

-- translations: public reads reviewed strings only
create policy tr_public_read on public.translations for select to anon, authenticated using (reviewed);
create policy tr_staff_read on public.translations for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy tr_write on public.translations for all to authenticated
  using (public.has_role(array['super_admin','content_editor','imam']))
  with check (public.has_role(array['super_admin','content_editor','imam']));

-- content pages
create policy pages_public_read on public.content_pages for select to anon, authenticated using (status = 'published');
create policy pages_staff_read on public.content_pages for select to authenticated
  using (public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy pages_write on public.content_pages for all to authenticated
  using (public.has_role(array['super_admin','committee_member','content_editor']))
  with check (public.has_role(array['super_admin','committee_member','content_editor']));

-- notification preferences: own row only
create policy np_own on public.notification_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- audit logs: read-only for super admins and committee; written only by the security-definer trigger
create policy audit_read on public.audit_logs for select to authenticated
  using (public.has_role(array['super_admin','committee_member']));

-- ---------- storage ----------
-- Private bucket; files are served through short-lived signed URLs created server-side.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy media_objects_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'media' and exists (
    select 1 from public.media_assets m where m.storage_path = storage.objects.name and m.status = 'published'
  ));
create policy media_objects_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.has_role(array['super_admin','committee_member','imam','treasurer','content_editor']));
create policy media_objects_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.has_role(array['super_admin','committee_member','content_editor','treasurer']));
create policy media_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.has_role(array['super_admin','committee_member','content_editor']));
