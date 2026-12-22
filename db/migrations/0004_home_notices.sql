-- Media IDs can be either database UUIDs or bundled image keys.
alter table jamia.announcements
  add column image_id varchar(100),
  add column show_popup boolean not null default false;
