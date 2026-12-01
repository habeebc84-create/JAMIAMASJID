-- Verified-only seed. Contains NO prayer times, events, people, phone numbers or payment details.
insert into public.roles (key, label, description) values
  ('super_admin', 'Super Administrator', 'Full access, grants roles'),
  ('committee_member', 'Committee Member', 'Approves content, prayer times and expenses'),
  ('imam', 'Imam', 'Prayer schedules and approval of religious/educational content'),
  ('treasurer', 'Treasurer', 'Donations, expenses, payment details'),
  ('content_editor', 'Content Editor', 'Drafts announcements, events, pages, photos and translations')
on conflict (key) do nothing;

insert into public.mosque_settings (id, ramadan_mode, donations_enabled, publish_financial_summary)
values (1, false, false, false)
on conflict (id) do nothing;

-- The first super administrator must be granted by hand in the SQL editor after they sign up:
--   insert into public.user_roles (user_id, role_key) values ('<their auth.users id>', 'super_admin');
-- (The API cannot do this: user_roles_grant forbids granting a role to yourself.)
