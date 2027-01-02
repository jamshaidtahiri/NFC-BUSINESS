-- TapDukaan: the whole database, for the business site and the shops' discount offers.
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

-- =====================================================================
-- The business site: private records, files, page counts and owners.
-- =====================================================================
-- Everything on the business site is one row here: a shop, an order, a payment, a chapter of the plan.
create table if not exists public.td_owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added timestamptz not null default now()
);
create table if not exists public.td_records (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  kind text not null check (kind ~ '^[a-z]{2,20}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 900000),
  gone boolean not null default false,
  version int not null default 1,
  changed timestamptz not null default now()
);
create index if not exists td_records_changed on public.td_records (changed, id);
-- What a record said before each change, so a mistake can be taken back. The last 20 are kept.
create table if not exists public.td_before (
  id text not null references public.td_records (id) on delete cascade,
  version int not null,
  data jsonb not null,
  gone boolean not null,
  changed timestamptz not null,
  primary key (id, version)
);
create table if not exists public.td_opens (
  shop text not null references public.shops (id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (shop, day)
);

create or replace function public.td_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.td_owners where user_id = (select auth.uid())) $$;

create or replace function public.td_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.version := 1;
  else
    new.id := old.id; new.kind := old.kind; new.version := old.version + 1;
    insert into public.td_before (id, version, data, gone, changed) values (old.id, old.version, old.data, old.gone, old.changed) on conflict do nothing;
    delete from public.td_before where id = old.id and version <= old.version - 20;
  end if;
  new.changed := clock_timestamp();
  return new;
end $$;
drop trigger if exists td_stamp on public.td_records;
create trigger td_stamp before insert or update on public.td_records for each row execute function public.td_stamp();

-- Only owners. A visitor who is signed out, and any other account (a shop's staff too), gets nothing.
alter table public.td_owners enable row level security;
alter table public.td_records enable row level security;
alter table public.td_before enable row level security;
alter table public.td_opens enable row level security;
revoke all on public.td_owners, public.td_records, public.td_before, public.td_opens from anon, authenticated;
grant select, insert, update on public.td_records to authenticated;
grant select on public.td_before to authenticated;
drop policy if exists "owners read" on public.td_records;
drop policy if exists "owners add" on public.td_records;
drop policy if exists "owners change" on public.td_records;
drop policy if exists "owners read before" on public.td_before;
create policy "owners read" on public.td_records for select to authenticated using ((select public.td_owner()));
create policy "owners add" on public.td_records for insert to authenticated with check ((select public.td_owner()));
create policy "owners change" on public.td_records for update to authenticated using ((select public.td_owner())) with check ((select public.td_owner()));
create policy "owners read before" on public.td_before for select to authenticated using ((select public.td_owner()));

-- Files: logos, designs, print files and receipts, in one private place.
insert into storage.buckets (id, name, public) values ('tdfiles', 'tdfiles', false) on conflict (id) do update set public = false;
drop policy if exists "td owners read files" on storage.objects;
drop policy if exists "td owners add files" on storage.objects;
drop policy if exists "td owners change files" on storage.objects;
drop policy if exists "td owners delete files" on storage.objects;
create policy "td owners read files" on storage.objects for select to authenticated using (bucket_id = 'tdfiles' and (select public.td_owner()));
create policy "td owners add files" on storage.objects for insert to authenticated with check (bucket_id = 'tdfiles' and (select public.td_owner()));
create policy "td owners change files" on storage.objects for update to authenticated using (bucket_id = 'tdfiles' and (select public.td_owner())) with check (bucket_id = 'tdfiles' and (select public.td_owner()));
create policy "td owners delete files" on storage.objects for delete to authenticated using (bucket_id = 'tdfiles' and (select public.td_owner()));

-- A shop's page was opened. It counts opens per day and knows nothing about who opened it.
create or replace function public.page_open(p_shop text) returns void language sql volatile security definer set search_path = '' as $$
  insert into public.td_opens as o (shop, day, n) select id, (now() at time zone 'Asia/Karachi')::date, 1 from public.shops where id = p_shop
  on conflict (shop, day) do update set n = least(o.n + 1, 20000) $$;

create or replace function public.td_need_owner() returns void language plpgsql stable set search_path = '' as $$
begin if not public.td_owner() then raise exception 'owners only' using errcode = '42501'; end if; end $$;

-- ---------- For the business site, owners only ----------
create or replace function public.owner_me() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', public.td_owner()) $$;
create or replace function public.owner_people() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform public.td_need_owner();
  return jsonb_build_object(
    'owners', (select coalesce(jsonb_agg(jsonb_build_object('email', u.email, 'me', u.id = auth.uid()) order by o.added), '[]') from public.td_owners o join auth.users u on u.id = o.user_id),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('email', u.email, 'shop', s.shop) order by s.shop), '[]') from public.staff s join auth.users u on u.id = s.user_id));
end $$;
create or replace function public.owner_add(p_email text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin perform public.td_need_owner();
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then return jsonb_build_object('state', 'nouser'); end if;
  if exists (select 1 from public.staff where user_id = u) then return jsonb_build_object('state', 'staff'); end if;
  insert into public.td_owners (user_id) values (u) on conflict do nothing;
  return jsonb_build_object('state', 'done');
end $$;
create or replace function public.owner_remove(p_email text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin perform public.td_need_owner();
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u = auth.uid() then return jsonb_build_object('state', 'self'); end if;
  delete from public.td_owners where user_id = u;
  return jsonb_build_object('state', case when found then 'done' else 'nouser' end);
end $$;
-- Shop staff see only their own shop's discount page. An owner can't be made staff by mistake.
create or replace function public.owner_staff(p_email text, p_shop text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin perform public.td_need_owner();
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then return jsonb_build_object('state', 'nouser'); end if;
  if exists (select 1 from public.td_owners where user_id = u) then return jsonb_build_object('state', 'owner'); end if;
  if p_shop is null then delete from public.staff where user_id = u; return jsonb_build_object('state', 'done'); end if;
  insert into public.staff (user_id, shop) values (u, p_shop) on conflict (user_id) do update set shop = excluded.shop;
  return jsonb_build_object('state', 'done');
end $$;
create or replace function public.owner_shop(p_id text, p_name text, p_on boolean default null, p_percent int default null, p_every_days int default null, p_valid_hours int default null) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s public.shops;
begin perform public.td_need_owner();
  insert into public.shops as x (id, name, offer_on, percent, every_days, valid_hours) values (p_id, p_name, coalesce(p_on, false), coalesce(p_percent, 10), coalesce(p_every_days, 30), coalesce(p_valid_hours, 24))
  on conflict (id) do update set name = excluded.name, offer_on = coalesce(p_on, x.offer_on), percent = coalesce(p_percent, x.percent), every_days = coalesce(p_every_days, x.every_days), valid_hours = coalesce(p_valid_hours, x.valid_hours)
  returning * into s;
  return to_jsonb(s);
end $$;
-- One shop's numbers between two days, for its monthly report and for the test. Days are Karachi days; the last one counts.
create or replace function public.owner_report(p_shop text, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Karachi'; z timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Karachi';
begin perform public.td_need_owner();
  return (select jsonb_build_object('on', s.offer_on, 'percent', s.percent, 'every_days', s.every_days, 'valid_hours', s.valid_hours,
    'opens', (select coalesce(sum(n), 0) from public.td_opens where shop = s.id and day between p_from and p_to),
    'customers', (select count(*) from public.customers where shop = s.id), 'agreed', (select count(*) from public.customers where shop = s.id and messages_ok),
    'joined', (select count(*) from public.customers where shop = s.id and joined >= a and joined < z),
    'given', (select count(*) from public.codes where shop = s.id and made >= a and made < z),
    'used', (select count(*) from public.codes where shop = s.id and used >= a and used < z),
    'back', (select count(distinct k.customer) from public.codes k where k.shop = s.id and k.used >= a and k.used < z and exists (select 1 from public.codes b where b.customer = k.customer and b.used < k.used)))
    from public.shops s where s.id = p_shop);
end $$;
-- How often each shop's page was opened: today, in the last 7 days, and in the last 30. Karachi days.
create or replace function public.owner_opens() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Karachi')::date;
begin perform public.td_need_owner();
  return (select coalesce(jsonb_object_agg(x.shop, jsonb_build_object('today', x.a, 'week', x.b, 'month', x.c)), '{}') from (
    select o.shop, coalesce(sum(o.n) filter (where o.day = t), 0) as a, coalesce(sum(o.n) filter (where o.day > t - 7), 0) as b, sum(o.n) as c from public.td_opens o where o.day > t - 30 and o.day <= t group by o.shop) x);
end $$;
-- Customers who agreed to messages, and only those: birthdays in the next days, or not seen for some days, or everyone.
create or replace function public.owner_customers(p_shop text, p_what text, p_days int default 7) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Karachi')::date;
begin perform public.td_need_owner();
  return (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'phone', x.phone, 'day', x.birth_day, 'month', x.birth_month, 'last', x.seen) order by x.seen nulls first, x.id), '[]') from (
    select c.*, (select max(used) from public.codes k where k.customer = c.id) as seen from public.customers c where c.shop = p_shop and c.messages_ok) x
    where case p_what
      when 'birthday' then exists (select 1 from generate_series(0, least(greatest(p_days, 0), 60)) g where extract(day from t + g) = x.birth_day and extract(month from t + g) = x.birth_month)
      when 'away' then coalesce(x.seen, x.joined) < now() - make_interval(days => p_days)
      when 'all' then true else false end);
end $$;
create or replace function public.owner_forget(p_shop text, p_phone text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin perform public.td_need_owner();
  delete from public.customers where shop = p_shop and phone = public.td_phone(p_phone);
  return jsonb_build_object('gone', found);
end $$;
-- Deletes a record for good, with everything it said before. Only for one that is already in the bin.
create or replace function public.owner_erase(p_id text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin perform public.td_need_owner();
  delete from public.td_records where id = p_id and gone;
  return jsonb_build_object('gone', found);
end $$;

-- The same rule again for everything above: nothing may be used unless it is named here.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.offer(text), public.offer_mine(text, text, boolean), public.offer_join(text, text, text, text, int, int, boolean), public.page_open(text) to anon, authenticated;
grant execute on function public.staff_home(), public.staff_save(boolean, int, int, int), public.staff_code(text, boolean), public.staff_forget(text) to authenticated;
grant execute on function public.td_owner(), public.owner_me(), public.owner_people(), public.owner_add(text), public.owner_remove(text), public.owner_staff(text, text), public.owner_shop(text, text, boolean, int, int, int),
  public.owner_report(text, date, date), public.owner_opens(), public.owner_customers(text, text, int), public.owner_forget(text, text), public.owner_erase(text) to authenticated;

-- The first time only: the people you added under Authentication become the owners.
insert into public.td_owners (user_id) select id from auth.users u where not exists (select 1 from public.td_owners) and not exists (select 1 from public.staff s where s.user_id = u.id);
notify pgrst, 'reload schema';
select coalesce('Ready. Owners: ' || string_agg(u.email, ', '), 'Ready, but there is no owner yet. Add a user under Authentication, then run this again.') as result from public.td_owners o join auth.users u on u.id = o.user_id;
