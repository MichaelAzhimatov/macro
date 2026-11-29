-- 0.4 sync-server — the one table behind /api/data. kind: day (legacy) | foods | targets | list | meta. owner_id is 'owner' until sharing arrives.
create table if not exists user_data (
  owner_id text not null default 'owner',
  kind text not null,
  key text not null,
  body text not null,
  updated_at text not null,
  primary key (owner_id, kind, key)
);

-- Row tables (storage v2): one table per kind, one row per item. `data` is the whole row as JSON, `seq` the position in this user's change order.
create table if not exists meals (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists meals_seq on meals (user, seq);
create index if not exists meals_date on meals (user, date);
create table if not exists workout_entries (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists workout_entries_seq on workout_entries (user, seq);
create index if not exists workout_entries_date on workout_entries (user, date);
create table if not exists workout_sets (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists workout_sets_seq on workout_sets (user, seq);
create index if not exists workout_sets_date on workout_sets (user, date);
create table if not exists sessions (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists sessions_seq on sessions (user, seq);
create index if not exists sessions_date on sessions (user, date);
create table if not exists weighins (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists weighins_seq on weighins (user, seq);
create index if not exists weighins_date on weighins (user, date);
create table if not exists sleep (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists sleep_seq on sleep (user, seq);
create index if not exists sleep_date on sleep (user, date);
create table if not exists body (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists body_seq on body (user, seq);
create index if not exists body_date on body (user, date);
create table if not exists notes (user text not null, id text not null, date text not null, rev integer not null, deleted integer not null default 0, data text not null, seq integer not null, primary key (user, id));
create index if not exists notes_seq on notes (user, seq);
create index if not exists notes_date on notes (user, date);
-- one change counter per user: numbering and the write commit together, so a reader's cursor never passes a row that is not visible yet
create table if not exists counters (user text primary key, seq integer not null);
