-- MakanFirst: database tables + privacy rules. Safe to run more than once.
-- Supabase dashboard → SQL Editor → paste this whole file → Run.

create table if not exists items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  qty           text check (char_length(qty) <= 30),
  category      text not null default 'other' check (category in ('vegetable','fruit','meat','seafood','dairy','egg','grain','bread','sauce','snack','drink','cooked','other')),
  bought        date not null default current_date,
  storage       text not null check (storage in ('fridge','freezer','pantry')),
  expires       date,
  expiry_source text not null check (expiry_source in ('label','estimated','user')),
  status        text not null default 'in_kitchen' check (status in ('in_kitchen','used','thrown')),
  opened        date,
  resolved_on   date,
  condition       text check (condition in ('fresh','ripe','overripe','wilting','spoiled','unknown')),
  condition_signs text check (char_length(condition_signs) <= 100),
  printed_text    text check (char_length(printed_text) <= 40),
  label_type      text check (label_type in ('use_by','best_by','expiry','unknown')),
  alt_date        date,
  needs_check     text check (needs_check in ('date_unclear','low_confidence','spoiled','no_date','duplicate')),
  est_price_sgd numeric(6,2),
  est_weight_g  integer,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists ai_usage (
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  kind     text not null check (kind in ('scan','chat','scan_date')),
  used_at  timestamptz not null default now()
);

-- Shelf life for foods not in shelf-life.json, learned from AI typical_days (see 4.2)
create table if not exists shelf_life_learned (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  fridge     integer check (fridge between 0 and 3650),
  freezer    integer check (freezer between 0 and 3650),
  pantry     integer check (pantry between 0 and 3650),
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);

-- Diet choices (fixed list only, no free text; see 4.4 #10)
create table if not exists user_settings (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  diet       text[] not null default '{}'
             check (diet <@ array['halal','vegetarian','no_pork','no_beef','no_shellfish','no_nuts','no_dairy']),
  updated_at timestamptz not null default now()
);

-- Row Level Security: each user sees only their own rows
alter table user_settings      enable row level security;
alter table items              enable row level security;
alter table ai_usage           enable row level security;
alter table shelf_life_learned enable row level security;

drop policy if exists "own items" on items;
create policy "own items" on items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ai_usage: users can only READ their own rows. Rows are added by consume_ai_quota() below,
-- so nobody can delete their own usage to get around the hourly limits.
drop policy if exists "own usage" on ai_usage;
drop policy if exists "own usage read" on ai_usage;
create policy "own usage read" on ai_usage
  for select using (auth.uid() = user_id);

drop policy if exists "own settings" on user_settings;
create policy "own settings" on user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own learned" on shelf_life_learned;
create policy "own learned" on shelf_life_learned
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Keep updated_at fresh on every change
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

drop trigger if exists items_updated_at on items;
create trigger items_updated_at before update on items
  for each row execute function set_updated_at();

create index if not exists items_user_status on items (user_id, status);
create index if not exists ai_usage_user_time on ai_usage (user_id, used_at);

-- Hourly limits (BUILD_PLAN 9.2): counts this user's calls in the last hour and records a new one if there is room.
-- Returns true when the call may go ahead, false when the limit is reached.
create or replace function consume_ai_quota(p_kind text, p_limit integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare used integer;
begin
  if auth.uid() is null or p_kind not in ('scan','chat','scan_date') then return false; end if;
  select count(*) into used from ai_usage
    where user_id = auth.uid() and kind = p_kind and used_at > now() - interval '1 hour';
  if used >= p_limit then return false; end if;
  insert into ai_usage (user_id, kind) values (auth.uid(), p_kind);
  return true;
end;
$$;
revoke all on function consume_ai_quota(text, integer) from public;
grant execute on function consume_ai_quota(text, integer) to authenticated;

-- ---------- Daily reminders (BUILD_PLAN Phase 12) ----------
-- Each phone that turns reminders on saves its push address here. Users see and change only their own.
create table if not exists push_subscriptions (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint   text not null check (char_length(endpoint) between 20 and 1000 and endpoint like 'https://%'),
  p256dh     text not null check (char_length(p256dh) between 20 and 200),
  auth       text not null check (char_length(auth) between 8 and 100),
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);
alter table push_subscriptions enable row level security;
drop policy if exists "own subscriptions" on push_subscriptions;
create policy "own subscriptions" on push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- A place for one secret that the daily job and the database share. No policy, so nobody can read it through the API.
create table if not exists app_secrets (
  name  text primary key,
  value text not null
);
alter table app_secrets enable row level security;
revoke all on app_secrets from anon, authenticated;

-- The daily job asks: who has food to use first? It must pass the shared secret.
-- Returns, per phone, how many foods are due and the first 3 names with their days left (negative = already expired).
drop function if exists get_due_reminders(text, date);
create function get_due_reminders(p_secret text, p_today date)
returns table (endpoint text, p256dh text, auth text, due_count integer, names text[], days integer[])
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select value from app_secrets where name = 'cron') then
    raise exception 'not allowed';
  end if;
  return query
    select s.endpoint, s.p256dh, s.auth, d.due_count, d.names, d.days
    from push_subscriptions s
    join lateral (
      select count(*)::integer as due_count,
             (array_agg(i.name order by i.expires, i.name))[1:3] as names,
             (array_agg((i.expires - p_today) order by i.expires, i.name))[1:3] as days
      from items i
      where i.user_id = s.user_id and i.status = 'in_kitchen' and i.expires is not null
        and i.expires <= p_today + 1 and i.expires >= p_today - 6
    ) d on d.due_count > 0;
end;
$$;
revoke all on function get_due_reminders(text, date) from public;
grant execute on function get_due_reminders(text, date) to anon;

-- The daily job removes a phone's address when Google says it is gone.
create or replace function forget_push_endpoint(p_secret text, p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select value from app_secrets where name = 'cron') then
    raise exception 'not allowed';
  end if;
  delete from push_subscriptions where endpoint = p_endpoint;
end;
$$;
revoke all on function forget_push_endpoint(text, text) from public;
grant execute on function forget_push_endpoint(text, text) to anon;
