begin;

-- Supabase no longer automatically exposes new tables through the Data API.
grant select on jamia.mosque_settings, jamia.prayer_schedules, jamia.prayer_overrides,
  jamia.announcements, jamia.events, jamia.educational_programmes, jamia.community_services,
  jamia.media_assets, jamia.content_pages, jamia.translations, jamia.donation_purposes,
  jamia.verified_payment_details to jamia_anon;

grant select on jamia.profiles, jamia.user_roles, jamia.user_permissions,
  jamia.content_versions, jamia.donations, jamia.expenses,
  jamia.notifications, jamia.audit_logs to jamia_authenticated;
grant select, update on jamia.mosque_settings to jamia_authenticated;
grant select, insert, update, delete on jamia.prayer_schedules, jamia.prayer_overrides,
  jamia.announcements, jamia.events, jamia.educational_programmes, jamia.community_services,
  jamia.media_assets, jamia.content_pages, jamia.translations, jamia.committee_members,
  jamia.donation_purposes to jamia_authenticated;
grant select, insert, update on jamia.verified_payment_details to jamia_authenticated;
grant select, delete on jamia.financial_reports to jamia_authenticated;

grant select, update on jamia.profiles to jamia_service_role;
grant select, insert on jamia.user_roles to jamia_service_role;
grant insert on jamia.audit_logs to jamia_service_role;
grant usage on sequence jamia.audit_logs_id_seq to jamia_service_role;

-- A public listing includes the member's name and position. Phone numbers remain staff-only.
revoke select on jamia.committee_members from jamia_anon;
grant select (id, full_name, position, sort_order, show_publicly, consent_to_publish)
  on jamia.committee_members to jamia_anon;
alter policy committee_members_public on jamia.committee_members to jamia_anon;

create function jamia.guard_public_content_publication() returns trigger
language plpgsql set search_path = '' as $$
declare
  publication_changed boolean;
begin
  if not jamia.is_api_call() then return new; end if;

  if tg_table_name = 'committee_members' then
    publication_changed := case when tg_op = 'INSERT' then new.show_publicly
      else new.show_publicly is distinct from old.show_publicly end;
    if publication_changed and not jamia.has_perm('committee', 'publish') then
      raise exception 'publishing requires the committee publish permission' using errcode = '42501';
    end if;
  elsif tg_table_name = 'translations' then
    publication_changed := case when tg_op = 'INSERT' then new.reviewed
      else new.reviewed is distinct from old.reviewed or (new.reviewed and
        (new.locale, new.key, new.value) is distinct from (old.locale, old.key, old.value)) end;
    if publication_changed and not jamia.has_perm('translations', 'publish') then
      raise exception 'publishing requires the translations publish permission' using errcode = '42501';
    end if;
    if not new.reviewed then
      new.reviewed_by := null;
    elsif publication_changed then
      if not jamia.has_perm('translations', 'approve') then
        raise exception 'reviewing a translation requires approval permission' using errcode = '42501';
      end if;
      new.reviewed_by := jamia_auth.uid();
    else
      new.reviewed_by := old.reviewed_by;
    end if;
  end if;
  return new;
end;
$$;

drop trigger committee_publish on jamia.committee_members;
create trigger committee_publish before insert or update on jamia.committee_members
  for each row execute function jamia.guard_public_content_publication();

drop trigger translations_approve on jamia.translations;
create trigger translations_publish before insert or update on jamia.translations
  for each row execute function jamia.guard_public_content_publication();

-- Notification preferences are retained for existing data. In-app access uses
-- the assigned permissions, including when making the request directly.
alter policy notifications_own on jamia.notifications
  using (user_id = jamia_auth.uid() and jamia.has_perm('notifications', 'view'));

create or replace function jamia.mark_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not jamia.has_perm('notifications', 'edit') then
    raise exception 'marking notifications read requires edit permission' using errcode = '42501';
  end if;
  update jamia.notifications set read_at = now()
    where user_id = jamia_auth.uid() and read_at is null;
end;
$$;
revoke execute on function jamia.mark_notifications_read() from public, jamia_anon;
grant execute on function jamia.mark_notifications_read() to jamia_authenticated;

commit;
