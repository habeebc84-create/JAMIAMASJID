begin;

-- Supabase no longer automatically exposes new tables through the Data API.
grant select on public.mosque_settings, public.prayer_schedules, public.prayer_overrides,
  public.announcements, public.events, public.educational_programmes, public.community_services,
  public.media_assets, public.content_pages, public.translations, public.donation_purposes,
  public.verified_payment_details to anon;

grant select on public.profiles, public.user_roles, public.user_permissions,
  public.content_versions, public.donations, public.expenses,
  public.notifications, public.audit_logs to authenticated;
grant select, update on public.mosque_settings to authenticated;
grant select, insert, update, delete on public.prayer_schedules, public.prayer_overrides,
  public.announcements, public.events, public.educational_programmes, public.community_services,
  public.media_assets, public.content_pages, public.translations, public.committee_members,
  public.donation_purposes to authenticated;
grant select, insert, update on public.verified_payment_details to authenticated;
grant select, delete on public.financial_reports to authenticated;

grant select, update on public.profiles to service_role;
grant select, insert on public.user_roles to service_role;
grant insert on public.audit_logs to service_role;
grant usage on sequence public.audit_logs_id_seq to service_role;

-- A public listing includes the member's name and position. Phone numbers remain staff-only.
revoke select on public.committee_members from anon;
grant select (id, full_name, position, sort_order, show_publicly, consent_to_publish)
  on public.committee_members to anon;
alter policy committee_members_public on public.committee_members to anon;

create function public.guard_public_content_publication() returns trigger
language plpgsql set search_path = '' as $$
declare
  publication_changed boolean;
begin
  if not public.is_api_call() then return new; end if;

  if tg_table_name = 'committee_members' then
    publication_changed := case when tg_op = 'INSERT' then new.show_publicly
      else new.show_publicly is distinct from old.show_publicly end;
    if publication_changed and not public.has_perm('committee', 'publish') then
      raise exception 'publishing requires the committee publish permission' using errcode = '42501';
    end if;
  elsif tg_table_name = 'translations' then
    publication_changed := case when tg_op = 'INSERT' then new.reviewed
      else new.reviewed is distinct from old.reviewed or (new.reviewed and
        (new.locale, new.key, new.value) is distinct from (old.locale, old.key, old.value)) end;
    if publication_changed and not public.has_perm('translations', 'publish') then
      raise exception 'publishing requires the translations publish permission' using errcode = '42501';
    end if;
    if not new.reviewed then
      new.reviewed_by := null;
    elsif publication_changed then
      if not public.has_perm('translations', 'approve') then
        raise exception 'reviewing a translation requires approval permission' using errcode = '42501';
      end if;
      new.reviewed_by := auth.uid();
    else
      new.reviewed_by := old.reviewed_by;
    end if;
  end if;
  return new;
end;
$$;

drop trigger committee_publish on public.committee_members;
create trigger committee_publish before insert or update on public.committee_members
  for each row execute function public.guard_public_content_publication();

drop trigger translations_approve on public.translations;
create trigger translations_publish before insert or update on public.translations
  for each row execute function public.guard_public_content_publication();

-- Notification preferences are retained for existing data. In-app access uses
-- the assigned permissions, including when making the request directly.
alter policy notifications_own on public.notifications
  using (user_id = auth.uid() and public.has_perm('notifications', 'view'));

create or replace function public.mark_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('notifications', 'edit') then
    raise exception 'marking notifications read requires edit permission' using errcode = '42501';
  end if;
  update public.notifications set read_at = now()
    where user_id = auth.uid() and read_at is null;
end;
$$;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

commit;
