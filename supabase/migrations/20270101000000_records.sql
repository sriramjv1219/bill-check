-- F7: the records that families agree to keep, without names. From the design that was tested on a local database
-- (design 06). It has not run on Supabase itself.

create table bills (
  id uuid primary key default gen_random_uuid(),
  code_hash bytea not null unique,          -- SHA-256 of the family's deletion code
  saved_on date not null,                   -- date in India, sent by the server
  consent_version text not null, rules_version text not null, reader_version text not null,
  source text not null check (source in ('pdf', 'photo', 'mixed')),
  hospital text, city text,                 -- tidied names; null when the bill does not show them
  bill_month date check (extract(day from bill_month) = 1),
  nights smallint, pages smallint not null, pages_unread smallint not null, gross_paise bigint,
  usefulness smallint check (usefulness between 1 and 5), nps smallint check (nps between 0 and 10),
  next_step text check (next_step in ('ask_hospital', 'pay', 'get_help', 'nothing', 'other'))
);
create index on bills (saved_on);
create table bill_lines (
  bill_id uuid references bills on delete cascade, line_no smallint,
  category text not null, item_id text,     -- catalogue id; null when not recognised
  qty_milli int, rate_paise bigint, amount_paise bigint not null,
  corrected boolean not null, primary key (bill_id, line_no)
);
create table bill_findings (
  bill_id uuid references bills on delete cascade, finding_no smallint,
  check_id text not null, class text not null check (class in ('likely_error', 'worth_asking')),
  line_nos smallint[] not null,             -- empty for findings about totals
  will_ask boolean,                         -- 'Will ask' or 'Not pursuing'; null when not marked
  at_stake_paise bigint, rating text check (rating in ('helpful', 'not_helpful', 'wrong')),
  primary key (bill_id, finding_no)
);
create table monthly_rates (
  month date, scope text check (scope in ('city', 'hospital')), place text, item_id text,
  bills int not null check (bills >= 10), p25 bigint, median bigint, p75 bigint,
  primary key (month, scope, place, item_id)
);

-- Returns false when this record was already saved, so a retry is safe.
create function save_bill(p jsonb) returns boolean language plpgsql set search_path = public as $$
declare b uuid;
begin
  insert into bills (code_hash, saved_on, consent_version, rules_version, reader_version, source, hospital, city,
                     bill_month, nights, pages, pages_unread, gross_paise, usefulness, nps, next_step)
  select decode(p->>'code_hash', 'hex'), x.saved_on, x.consent_version, x.rules_version, x.reader_version, x.source,
         x.hospital, x.city, x.bill_month, x.nights, x.pages, x.pages_unread, x.gross_paise, x.usefulness, x.nps, x.next_step
  from jsonb_to_record(p) x(saved_on date, consent_version text, rules_version text, reader_version text, source text,
       hospital text, city text, bill_month date, nights smallint, pages smallint, pages_unread smallint, gross_paise bigint,
       usefulness smallint, nps smallint, next_step text)
  on conflict (code_hash) do nothing returning id into b;
  if b is null then return false; end if;
  insert into bill_lines select b, x.* from jsonb_to_recordset(p->'lines')
    x(line_no smallint, category text, item_id text, qty_milli int, rate_paise bigint, amount_paise bigint, corrected boolean);
  insert into bill_findings select b, x.* from jsonb_to_recordset(p->'findings')
    x(finding_no smallint, check_id text, class text, line_nos smallint[], will_ask boolean, at_stake_paise bigint, rating text);
  return true;
end $$;

create function delete_bill(hash text) returns boolean language sql set search_path = public as $$
  with d as (delete from bills where code_hash = decode(hash, 'hex') returning 1) select exists (select 1 from d) $$;

create function daily_job(today date) returns void language plpgsql set search_path = public as $$
declare m date := date_trunc('month', today - interval '1 month')::date;
begin
  insert into monthly_rates
  select m, s.scope, s.place, s.item_id, count(*), percentile_cont(.25) within group (order by s.rate),
         percentile_cont(.5) within group (order by s.rate), percentile_cont(.75) within group (order by s.rate)
  from (select v.scope, v.place, l.item_id, b.id, avg(l.rate_paise) rate   -- one vote per bill
        from bills b join bill_lines l on l.bill_id = b.id
        cross join lateral (values ('city', b.city), ('hospital', b.hospital || coalesce(', ' || b.city, ''))) v(scope, place)
        where b.saved_on >= m and b.saved_on < m + interval '1 month'
          and v.place is not null and l.item_id is not null and l.rate_paise is not null
        group by 1, 2, 3, 4) s
  group by 1, 2, 3, 4 having count(*) >= 10
  on conflict do nothing;
  delete from bills where saved_on <= today - 84;
end $$;

alter table bills enable row level security;         alter table bill_lines enable row level security;
alter table bill_findings enable row level security; alter table monthly_rates enable row level security;
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
-- The functions run with the caller's rights, and a new project gives the server role none on a new table. No record is
-- ever changed, so there is no update.
grant select, insert, delete on bills, bill_lines, bill_findings, monthly_rates to service_role;
grant execute on function save_bill(jsonb), delete_bill(text), daily_job(date) to service_role;
