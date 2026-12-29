-- TapDukaan discount offers: the database for all shops.
-- In Supabase, open SQL Editor, paste all of this and press Run. Running it again is safe and keeps your data.
-- No visitor can read these tables. The pages can only use the functions below, and the rules are checked here.

create table if not exists public.shops (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null,
  offer_on boolean not null default false,
  percent int not null default 10 check (percent between 1 and 100),
  every_days int not null default 30 check (every_days between 0 and 366),   -- 0 means one time only
  valid_hours int not null default 24 check (valid_hours between 1 and 720)
);
create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  shop text not null references public.shops (id) on delete cascade
);
create table if not exists public.customers (
  id bigint generated always as identity primary key,
  shop text not null references public.shops (id) on delete cascade,
  phone text not null check (phone ~ '^923[0-9]{9}$'),
  name text not null check (length(name) between 1 and 60),
  birth_day int check (birth_day between 1 and 31),
  birth_month int check (birth_month between 1 and 12),
  messages_ok boolean not null default false,
  device text,
  joined timestamptz not null default now(),
  unique (shop, phone)
);
create table if not exists public.codes (
  id bigint generated always as identity primary key,
  shop text not null references public.shops (id) on delete cascade,
  customer bigint not null references public.customers (id) on delete cascade,
  code text not null,
  percent int not null,
  made timestamptz not null default now(),
  ends timestamptz not null,
  used timestamptz,
  used_by uuid,
  unique (shop, code)
);
create index if not exists codes_customer on public.codes (customer);
create index if not exists codes_made on public.codes (shop, made);
create index if not exists customers_device on public.customers (shop, device);

alter table public.shops enable row level security;
alter table public.staff enable row level security;
alter table public.customers enable row level security;
alter table public.codes enable row level security;
revoke all on public.shops, public.staff, public.customers, public.codes from anon, authenticated;

-- ---------- Used inside the database only ----------
create or replace function public.td_new_code() returns text language plpgsql volatile set search_path = '' as $$
declare a constant text := 'ACDEFGHJKLMNPQRTUVWXY34679'; b bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'); r text := ''; i int := 0; v int;
begin
  while length(r) < 6 and i < 32 loop
    v := get_byte(b, i); i := i + 1;
    continue when i in (7, 9, 23, 25) or v >= 234;  -- skip the bytes that are not fully random, and keep every letter equally likely
    r := r || substr(a, v % 26 + 1, 1);
  end loop;
  return r;
end $$;
create or replace function public.td_device(token text) returns text language sql immutable set search_path = '' as $$
  select case when length(token) between 32 and 100 then encode(sha256(convert_to(token, 'UTF8')), 'hex') end $$;
create or replace function public.td_phone(p text) returns text language sql immutable set search_path = '' as $$
  select case when d ~ '^03[0-9]{9}$' then '92' || substr(d, 2) when d ~ '^0092' then substr(d, 3) else d end from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x $$;
create or replace function public.td_my_shop() returns text language sql stable security definer set search_path = '' as $$
  select shop from public.staff where user_id = (select auth.uid()) $$;

-- What one customer gets now: a code they still hold, a date to come back, or a new code when "make" is true.
create or replace function public.td_state(c public.customers, make boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s public.shops; k public.codes; last timestamptz; n text;
begin
  select * into s from public.shops where id = c.shop;
  select * into k from public.codes where customer = c.id and used is null and ends > now() order by made desc limit 1;
  if found then return jsonb_build_object('state', 'code', 'name', c.name, 'code', k.code, 'percent', k.percent, 'ends', k.ends); end if;
  if not s.offer_on then return jsonb_build_object('state', 'off'); end if;
  select max(used) into last from public.codes where customer = c.id;
  if last is not null and s.every_days = 0 then return jsonb_build_object('state', 'done', 'name', c.name); end if;
  if last is not null and last + make_interval(days => s.every_days) > now() then return jsonb_build_object('state', 'early', 'name', c.name, 'percent', s.percent, 'next', last + make_interval(days => s.every_days)); end if;
  if not make then return jsonb_build_object('state', 'ready', 'name', c.name, 'percent', s.percent); end if;
  if (select count(*) from public.codes where shop = c.shop and made > now() - interval '10 minutes') >= 60 then return jsonb_build_object('state', 'busy'); end if;
  loop
    n := public.td_new_code();
    insert into public.codes (shop, customer, code, percent, ends) values (c.shop, c.id, n, s.percent, now() + make_interval(hours => s.valid_hours)) on conflict (shop, code) do nothing;
    exit when found;
  end loop;
  return public.td_state(c, false);
end $$;

-- ---------- For the customer's page ----------
create or replace function public.offer(p_shop text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('on', offer_on, 'percent', percent) from public.shops where id = p_shop $$;

-- The same phone comes back. It is known by a long random word that only that phone holds.
create or replace function public.offer_mine(p_shop text, p_device text, p_make boolean default false) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare c public.customers;
begin
  select * into c from public.customers where shop = p_shop and device = public.td_device(p_device) limit 1 for update;
  if not found then return jsonb_build_object('state', case when (select offer_on from public.shops where id = p_shop) then 'new' else 'off' end); end if;
  return public.td_state(c, p_make);
end $$;

create or replace function public.offer_join(p_shop text, p_device text, p_name text, p_phone text, p_day int, p_month int, p_messages boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare c public.customers; r jsonb; ph text := public.td_phone(p_phone); dv text := public.td_device(p_device);
begin
  if not coalesce((select offer_on from public.shops where id = p_shop), false) then return jsonb_build_object('state', 'off'); end if;
  if ph !~ '^923[0-9]{9}$' or dv is null or length(trim(coalesce(p_name, ''))) not between 1 and 60 then return jsonb_build_object('state', 'wrong'); end if;
  if (select count(*) from public.customers where shop = p_shop and joined > now() - interval '10 minutes') >= 60 then return jsonb_build_object('state', 'busy'); end if;
  insert into public.customers (shop, phone, name, birth_day, birth_month, messages_ok) values (p_shop, ph, trim(p_name), p_day, p_month, coalesce(p_messages, false)) on conflict (shop, phone) do nothing;
  select * into c from public.customers where shop = p_shop and phone = ph for update;
  if c.device is distinct from dv then
    r := public.td_state(c, false);
    -- Another phone already used this number: give nothing away about that customer.
    if c.device is not null and r ->> 'state' <> 'ready' then return jsonb_build_object('state', 'taken'); end if;
    update public.customers set device = null where shop = p_shop and device = dv;
    update public.customers set device = dv where id = c.id returning * into c;
  end if;
  return public.td_state(c, true);
end $$;

-- ---------- For the staff page. Each works only for the shop of the person signed in ----------
create or replace function public.staff_home() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop', id, 'name', name, 'on', offer_on, 'percent', percent, 'every_days', every_days, 'valid_hours', valid_hours,
    'used', (select count(*) from public.codes k where k.shop = s.id and k.used > now() - interval '30 days'), 'customers', (select count(*) from public.customers c where c.shop = s.id))
  from public.shops s where id = public.td_my_shop() $$;
create or replace function public.staff_save(p_on boolean, p_percent int, p_every_days int, p_valid_hours int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.shops set offer_on = p_on, percent = p_percent, every_days = p_every_days, valid_hours = p_valid_hours where id = public.td_my_shop();
  if not found then raise exception 'not staff'; end if;
  return public.staff_home();
end $$;
-- Looks at a code, and marks it used when p_use is true. Two tills pressing at once: only one succeeds.
create or replace function public.staff_code(p_code text, p_use boolean default false) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare k public.codes; my text := public.td_my_shop(); n text;
begin
  if my is null then raise exception 'not staff'; end if;
  select * into k from public.codes where shop = my and code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then return jsonb_build_object('state', 'none'); end if;
  select name into n from public.customers where id = k.customer;
  if k.used is not null then return jsonb_build_object('state', 'used', 'name', n, 'percent', k.percent, 'at', k.used); end if;
  if k.ends <= now() then return jsonb_build_object('state', 'ended', 'name', n, 'percent', k.percent, 'at', k.ends); end if;
  if not p_use then return jsonb_build_object('state', 'good', 'name', n, 'percent', k.percent, 'at', k.ends); end if;
  update public.codes set used = now(), used_by = auth.uid() where id = k.id;
  return jsonb_build_object('state', 'done', 'name', n, 'percent', k.percent, 'at', now());
end $$;
create or replace function public.staff_forget(p_phone text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.td_my_shop() is null then raise exception 'not staff'; end if;
  delete from public.customers where shop = public.td_my_shop() and phone = public.td_phone(p_phone);
  return jsonb_build_object('gone', found);
end $$;

-- ---------- For you, in the SQL Editor ----------
create or replace function public.add_shop(p_id text, p_name text) returns text language sql volatile set search_path = '' as $$
  insert into public.shops (id, name) values (p_id, p_name) on conflict (id) do update set name = excluded.name returning 'Ready: ' || id $$;
create or replace function public.add_staff(p_email text, p_shop text) returns text language plpgsql volatile set search_path = '' as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then return 'No user has that email yet. Add the user first, under Authentication.'; end if;
  insert into public.staff (user_id, shop) values (u, p_shop) on conflict (user_id) do update set shop = excluded.shop;
  return 'Ready: ' || p_email || ' can manage ' || p_shop;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.offer(text), public.offer_mine(text, text, boolean), public.offer_join(text, text, text, text, int, int, boolean) to anon, authenticated;
grant execute on function public.staff_home(), public.staff_save(boolean, int, int, int), public.staff_code(text, boolean), public.staff_forget(text) to authenticated;
