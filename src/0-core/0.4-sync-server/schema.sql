-- 0.4 sync-server — the one table behind /api/data. kind: day | foods | targets | list. owner_id is 'owner' until sharing arrives.
create table if not exists user_data (
  owner_id text not null default 'owner',
  kind text not null,
  key text not null,
  body text not null,
  updated_at text not null,
  primary key (owner_id, kind, key)
);
