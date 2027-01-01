-- migrations/000_schema.sql — הנהלה רוחנית: הסכימה החיה

-- ── משותף לפרויקט ──

-- פונקציה חדשה נולדת סגורה — Postgres פותח אותה ל-public, ו-Supabase ל-anon ול-authenticated; ההרשאה — ב-grant שלה, רק למי שקורא לה.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.sh_auth_log (
  id bigint generated always as identity,
  created_at timestamp with time zone not null default now(),
  app text not null,
  login text not null,
  reason text not null,
  constraint sh_auth_log_pkey PRIMARY KEY (id)
);

create table if not exists public.sh_backup (
  id bigint generated always as identity,
  created_at timestamp with time zone default now(),
  key text,
  value text,
  constraint sh_backup_pkey PRIMARY KEY (id)
);

create table if not exists public.sh_history (
  id bigint generated always as identity,
  changed_at timestamp with time zone not null default now(),
  table_name text not null,
  row_key text,
  op text not null,
  actor text,
  old_row jsonb,
  new_row jsonb,
  devkind text,
  via text,
  constraint sh_history_pkey PRIMARY KEY (id),
  constraint sh_history_op_check CHECK ((op = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])))
);

create table if not exists public.sh_keys (
  key text not null,
  value jsonb not null,
  created_at timestamp with time zone not null default now(),
  constraint sh_keys_pkey PRIMARY KEY (key)
);

create table if not exists public.sh_logins (
  app text not null,
  user_key text not null,
  device text not null,
  devname text,
  login text,
  first_at timestamp with time zone not null default now(),
  last_at timestamp with time zone,
  constraint sh_logins_pkey PRIMARY KEY (app, user_key, device)
);

-- מדידת השימוש — כניסות וזמן פעיל, לכל משתמש, מכשיר ושעה; נכתבת רק מהשער (sh-gate, sh_usage_add); hw — המכשיר עצמו, אחד לכל האפליקציות
create table if not exists public.sh_usage (
  app text not null,
  user_key text not null,
  device text not null,
  devkind text,
  hour timestamp with time zone not null,
  opens integer not null default 0,
  active_seconds integer not null default 0,
  last_seen timestamp with time zone,
  hw text,
  constraint sh_usage_pkey PRIMARY KEY (app, user_key, device, hour)
);

create table if not exists public.sh_push (
  id bigint generated always as identity,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  app text not null,
  device text not null,
  user_key text not null,
  kind text not null,
  token text not null,
  constraint sh_push_pkey PRIMARY KEY (id),
  constraint sh_push_app_device_key UNIQUE (app, device),
  constraint sh_push_kind_check CHECK ((kind = ANY (ARRAY['fcm'::text, 'web'::text])))
);

create table if not exists public.sh_sync_log (
  id bigint generated always as identity,
  created_at timestamp with time zone default now(),
  device_id text,
  user_name text,
  action text,
  key text,
  record_count integer,
  details jsonb,
  client_at timestamp with time zone,
  constraint sh_sync_log_pkey PRIMARY KEY (id)
);

create index if not exists sh_backup_key_created_idx ON public.sh_backup USING btree (key, created_at DESC);
create index if not exists sh_history_table_at_idx ON public.sh_history USING btree (table_name, changed_at);
create index if not exists sh_history_changed_at_idx ON public.sh_history USING btree (changed_at);

CREATE OR REPLACE FUNCTION public.bk_fn_def(p_name text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select pg_get_functiondef(p.oid)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = p_name
     and p_name in ('bk_retention_keys', 'bk_retention_sweep')
   limit 1;
$function$;
revoke all on function public.bk_fn_def(p_name text) from public, anon, authenticated, service_role;
grant execute on function public.bk_fn_def(p_name text) to anon, authenticated, service_role;

-- מפתח שאינו ברשימה אינו מתפנה לעולם · והרשימה אחת לשני הפרויקטים — הבלוק זהה בית-לבית, ומפתח של הפרויקט השני אינו קיים כאן
-- כל מקור נכתב בשכבה — ANCHOR: או DIFF: לפני המפתח
CREATE OR REPLACE FUNCTION public.bk_retention_keys()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(array_agg(distinct b.key), '{}'::text[])
    from (select distinct key from public.sh_backup) b
   where b.key like 'ANCHOR:%' or b.key like 'DIFF:%'
$function$;
revoke all on function public.bk_retention_keys() from public, anon, authenticated, service_role;
grant execute on function public.bk_retention_keys() to service_role;

CREATE OR REPLACE FUNCTION public.bk_retention_sweep(p_days integer DEFAULT 30)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_keys text[] := public.bk_retention_keys(); v_age integer := 0; v_cap integer := 0;
begin
  if p_days is null or p_days < 7 then raise exception 'bk_retention_sweep: חלון קצר מ-7 ימים — מסרב לרוץ'; end if;
  if v_keys is null or cardinality(v_keys) = 0 then return 0; end if;
  delete from public.sh_backup where key = any (v_keys) and created_at < now() - make_interval(days => p_days);
  get diagnostics v_age = row_count;
  with ranked as (select id, key, row_number() over (partition by key order by created_at desc, id desc) as rn from public.sh_backup where key = any (v_keys))
  delete from public.sh_backup b using ranked r where b.id = r.id
     and r.rn > case when r.key like 'ANCHOR:%' then 4 when r.key like 'DIFF:%' then 30 end;
  get diagnostics v_cap = row_count;
  if (v_age + v_cap) > 0 then
    insert into public.sh_sync_log (device_id, user_name, action, key, record_count, details)
    values ('pg_cron', null, 'retention', null, v_age + v_cap, jsonb_build_object('days', p_days, 'keys', cardinality(v_keys), 'aged', v_age, 'capped', v_cap));
  end if;
  return v_age + v_cap;
end $function$;
revoke all on function public.bk_retention_sweep(p_days integer) from public, anon, authenticated, service_role;
grant execute on function public.bk_retention_sweep(p_days integer) to service_role;

-- הגיבוי הלילי — בשרת, ולא במכשירים: עותק שאינו תלוי ברשת, בכניסה או במכשיר (`bk_nightly`, לפני הפינוי).
-- הטבלאות — כל טבלה ב-public שיש לה updated_at ואינה sh_, כמו יומן השינויים — טבלה חדשה מגובה מעצמה — חוץ מפרטי כניסה וגישה
-- ומטיוטות: _users · _links · _locks · _drafts. עוגן מלא כשאין לטבלה עוגן מהשבוע האחרון (או p_anchor), ובשאר הלילות —
-- דיפרנציאלי: אילו שורות השתנו — מיומן השינויים, לפי זמן השרת, כך ששורה שנכתבה באיחור ממכשיר בלי רשת אינה נשמטת; והשורה עצמה — מהטבלה, ושורה שנמחקה — old_row ו-"_deleted".
CREATE OR REPLACE FUNCTION public.bk_nightly(p_anchor boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t record; v_now timestamptz := now(); v_since timestamptz; v_val text; v_a int := 0; v_d int := 0;
begin
  for t in
    select c.relname, (select split_part(encode(g.tgargs, 'escape'), '\000', 1) from pg_trigger g
                        where g.tgrelid = c.oid and g.tgname = c.relname || '_history') as key_col from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname not like 'sh\_%'
       and c.relname !~ '_(users|links|locks|drafts)$'
       and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'updated_at' and not a.attisdropped)
     order by c.relname
  loop
    if p_anchor or not exists (select 1 from public.sh_backup
                                where key = 'ANCHOR:' || t.relname and created_at > v_now - interval '7 days') then
      execute format('select coalesce(json_agg(x)::text, ''[]'') from public.%I x', t.relname) into v_val;
      insert into public.sh_backup (key, value) values ('ANCHOR:' || t.relname, v_val);
      v_a := v_a + 1;
    else
      select max(created_at) into v_since from public.sh_backup
       where key in ('ANCHOR:' || t.relname, 'DIFF:' || t.relname);
      execute format('select json_agg(case when x.%2$I is null then h.old_row || ''{"_deleted": true}''::jsonb else to_jsonb(x) end)::text
        from (select distinct on (row_key) row_key, old_row from public.sh_history
               where table_name = %1$L and changed_at > $1 and changed_at <= $2 order by row_key, changed_at desc, id desc) h
        left join public.%1$I x on x.%2$I::text = h.row_key', t.relname, coalesce(t.key_col, 'client_id')) into v_val using v_since, v_now;
      if v_val is not null then
        insert into public.sh_backup (key, value) values ('DIFF:' || t.relname, v_val);
        v_d := v_d + 1;
      end if;
    end if;
  end loop;
  insert into public.sh_sync_log (device_id, user_name, action, key, record_count, details)
  values ('pg_cron', null, 'backup', null, v_a + v_d, jsonb_build_object('anchors', v_a, 'diffs', v_d));
  return v_a + v_d;
end $function$;
revoke all on function public.bk_nightly(boolean) from public, anon, authenticated, service_role;
grant execute on function public.bk_nightly(boolean) to service_role;

CREATE OR REPLACE FUNCTION public.sh_history_attach()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; k text; v integer := 0;
begin
  for r in
    select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'updated_at' and not a.attisdropped)
       and c.relname not like 'sh\_%' and c.relname !~ '_locks$'
  loop
    k := case when exists (select 1 from pg_attribute a where a.attrelid = (quote_ident(r.relname))::regclass and a.attname = 'client_id' and not a.attisdropped)
              and not exists (select 1 from pg_constraint p where p.conrelid = (quote_ident(r.relname))::regclass and p.contype = 'p'
                              and pg_get_constraintdef(p.oid) not like '%client_id%')
              then 'client_id' else 'key' end;
    execute format('drop trigger if exists %I on public.%I', r.relname || '_history', r.relname);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.sh_history_log(%L)', r.relname || '_history', r.relname, k);
    v := v + 1;
  end loop;
  return v;
end $function$;
revoke all on function public.sh_history_attach() from public, anon, authenticated, service_role;
grant execute on function public.sh_history_attach() to service_role;

CREATE OR REPLACE FUNCTION public.sh_history_attach_missing()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when exists (
    select 1 from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname not like 'sh\_%' and c.relname !~ '_locks$'
       and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'updated_at' and not a.attisdropped)
       and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = c.relname || '_history'))
  then public.sh_history_attach() else 0 end
$function$;
revoke all on function public.sh_history_attach_missing() from public, anon, authenticated, service_role;
grant execute on function public.sh_history_attach_missing() to service_role;

CREATE OR REPLACE FUNCTION public.sh_history_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- via — מאיפה באה הכתיבה: automation — משימה מתוזמנת (pg_cron) · model — אסימון של לקוח OAuth (המחבר של קלוד) ·
-- gate — שער בשרת או דף ציבורי (service_role · anon) · app — משתמש מחובר באפליקציה · db — חיבור ישיר בלי אסימון.
-- devkind — באפליקציה: הכותרת x-device-kind (pc · app · mobile), ובלעדיה לפי user-agent; ובשאר — כמו via.
declare
  o jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  j jsonb := auth.jwt();
  h jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  v text;
  k text;
  r text;
begin
  -- מה שאין בו מה לשחזר אינו נרשם: עדכון שרק חותמת הזמן השתנתה בו, ומפתחות last_ — חותמת השינוי ומקום הקריאה האחרון; ומנעולים — בלי טריגר (sh_history_attach)
  if tg_op = 'UPDATE' and o - 'updated_at' = n - 'updated_at' then return null; end if;
  if tg_argv[0] = 'key' and coalesce(n, o) ->> 'key' like 'last\_%' then return null; end if;
  r := coalesce(n, o) ->> coalesce(tg_argv[0], 'client_id');
  -- בעדכון — רק השדות שהשתנו, לפני ואחרי; והשדות שהטריגר מוסר אחרי המפתח נשמרים תמיד: כשהמפתח לבדו אינו מזהה שורה
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(e.key, o -> e.key), jsonb_object_agg(e.key, e.value) into o, n
      from jsonb_each(n) e where e.value is distinct from o -> e.key or e.key = any(tg_argv[1:]);
  end if;
  v := case when current_setting('application_name', true) = 'pg_cron' then 'automation'
            when j ->> 'client_id' is not null then 'model'
            when j ->> 'role' in ('service_role', 'anon') then 'gate'
            when j ->> 'role' = 'authenticated' then 'app'
            else 'db' end;
  k := case when v <> 'app' then v
            when h ->> 'x-device-kind' in ('pc', 'app', 'mobile') then h ->> 'x-device-kind'
            when h ->> 'user-agent' ~* 'android|iphone|ipad|mobi' then 'mobile'
            when h ->> 'user-agent' is not null then 'pc' end;
  insert into public.sh_history (table_name, row_key, op, actor, old_row, new_row, devkind, via)
  values (tg_table_name, r, tg_op,
          coalesce(nullif(j ->> 'email', ''), current_user), o, n, k, v);
  return null;
end $function$;
revoke all on function public.sh_history_log() from public, anon, authenticated, service_role;
grant execute on function public.sh_history_log() to service_role;

-- עדכון שחותמתו מוקדמת מזו שבמסד מדולג — כלל המיזוג, גם במסד; הטריגר בכל טבלה מסונכרנת, ושמו פותח ב-a כדי שירוץ ראשון.
CREATE OR REPLACE FUNCTION public.sh_lww_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.updated_at is not null and old.updated_at is not null and new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end $function$;
revoke all on function public.sh_lww_guard() from public, anon, authenticated, service_role;
grant execute on function public.sh_lww_guard() to service_role;

CREATE OR REPLACE FUNCTION public.sh_is_user()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f record; ok boolean;
begin
  for f in select p.proname from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.pronargs = 0
             and p.proname like '%\_is\_user' and p.proname <> 'sh_is_user'
           order by p.proname loop
    execute format('select public.%I()', f.proname) into ok;
    if ok then return true; end if;
  end loop;
  return false;
end $function$;
revoke all on function public.sh_is_user() from public, anon, authenticated, service_role;
grant execute on function public.sh_is_user() to authenticated, service_role;

-- גריעת המצבות — הגריעה היחידה במסד, בסף של TOMB_TTL_MS; רשימת הטבלאות נקראת מהמסד בכל ריצה ואינה מוקלדת
CREATE OR REPLACE FUNCTION public.tomb_retention_sweep(p_days integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tbl text;
  v_ref text;
  v_n   integer;
  v_all integer := 0;
  v_per jsonb := '{}'::jsonb;
begin
  if p_days is null or p_days < 90 then
    raise exception 'tomb_retention_sweep: סף קצר מ-90 ימים — מסרב לרוץ';
  end if;
  -- הסדר מהמפתחות הזרים: הילד לפני האב (התשלומים לפני התלמיד), והאב נשאר כל עוד שורה כלשהי מצביעה אליו
  for v_tbl, v_ref in
    with recursive fk as (
      select con.conrelid as c, con.confrelid as p,
             format(' and not exists (select 1 from %s x where %s)', con.conrelid::regclass,
               (select string_agg(format('x.%I = t.%I', ca.attname, pa.attname), ' and ')
                  from unnest(con.conkey, con.confkey) as k(ck, pk)
                  join pg_attribute ca on ca.attrelid = con.conrelid and ca.attnum = k.ck
                  join pg_attribute pa on pa.attrelid = con.confrelid and pa.attnum = k.pk)) as cond
        from pg_constraint con
       where con.contype = 'f' and con.connamespace = 'public'::regnamespace
    ),
    lv(t, n) as (
      select r.oid, 0
        from pg_class r
       where r.relnamespace = 'public'::regnamespace and r.relkind = 'r'
         and (select count(*) from pg_attribute a where a.attrelid = r.oid and a.attname in ('deleted', 'deleted_at') and not a.attisdropped) = 2
      union
      select fk.p, lv.n + 1 from lv join fk on fk.c = lv.t and fk.p <> fk.c where lv.n < 20
    )
    select r.relname, coalesce((select string_agg(fk.cond, '') from fk where fk.p = r.oid), '')
      from pg_class r join lv on lv.t = r.oid
     where exists (select 1 from lv z where z.t = r.oid and z.n = 0)
     group by r.oid, r.relname
     order by max(lv.n), r.relname
  loop
    execute format('delete from public.%I t where t.deleted and t.deleted_at < now() - make_interval(days => $1)%s', v_tbl, v_ref)
      using p_days;
    get diagnostics v_n = row_count;
    if v_n > 0 then v_per := v_per || jsonb_build_object(v_tbl, v_n); end if;
    v_all := v_all + v_n;
  end loop;

  if v_all > 0 then
    insert into public.sh_sync_log (device_id, user_name, action, key, record_count, details)
    values ('pg_cron', null, 'tomb_retention', null, v_all, jsonb_build_object('days', p_days, 'tables', v_per));
  end if;

  return v_all;
end;
$function$;
revoke all on function public.tomb_retention_sweep(p_days integer) from public, anon, authenticated, service_role;
grant execute on function public.tomb_retention_sweep(p_days integer) to service_role;

-- revoke לפני grant — GRANT מוסיף ואינו מחליף, וטבלה חדשה ב-Supabase נולדת עם DELETE ו-TRUNCATE ל-anon.
revoke all on table public.sh_auth_log from anon, authenticated;
grant all on table public.sh_auth_log to service_role;
revoke all on sequence public.sh_auth_log_id_seq from anon, authenticated;
grant usage, select, update on sequence public.sh_auth_log_id_seq to authenticated, service_role;
-- הוספה לשורת השעה — מהשער בלבד: מה שנצבר היום — בשעה שבה הגיע, ומה שנצבר ביום קודם (בלי רשת) — בשעה האחרונה שלו;
-- הערכים חסומים: כניסות עד 50 וזמן עד יממה, בקריאה ובשורה
CREATE OR REPLACE FUNCTION public.sh_usage_add(p_app text, p_user text, p_device text, p_kind text, p_day date, p_opens integer, p_seconds integer, p_hw text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.sh_usage as u (app, user_key, device, devkind, hour, opens, active_seconds, last_seen, hw)
  values (p_app, p_user, p_device, p_kind,
          case when p_day = (now() at time zone 'Asia/Jerusalem')::date then date_trunc('hour', now())
               else (p_day + time '23:00') at time zone 'Asia/Jerusalem' end,
          greatest(0, least(coalesce(p_opens, 0), 50)), greatest(0, least(coalesce(p_seconds, 0), 86400)), now(), p_hw)
  on conflict (app, user_key, device, hour) do update
    set devkind = excluded.devkind, opens = u.opens + excluded.opens,
        active_seconds = least(86400, u.active_seconds + excluded.active_seconds), last_seen = now(), hw = coalesce(excluded.hw, u.hw)
$function$;
revoke all on function public.sh_usage_add(text, text, text, text, date, integer, integer, text) from public, anon, authenticated, service_role;
grant execute on function public.sh_usage_add(text, text, text, text, date, integer, integer, text) to service_role;
-- דוח השימוש — הפעולות (sh_history), הזמן והכניסות (sh_usage) והמכשירים (sh_logins), לכל אדם, אפליקציה ושעה; נקרא רק מהפונקציה sh-usage.
-- שורה: a פעולות [אפליקציה, אדם, שעה, סוג, מספר] · u זמן [אפליקציה, אדם, שעה, סוג, שניות, כניסות, מכשיר] · l כניסה אחרונה [אפליקציה, אדם, שעה, סוג, מכשיר]; שעה — מספר השעות מ-1970. · s נראה לאחרונה, ב-4 השעות האחרונות [אפליקציה, אדם, רגע, מכשיר]
-- אדם — בלי כתובת מייל: גיבוב, והשם בנפרד (names). החתמת שעון — של מי שהוחתם.
CREATE OR REPLACE FUNCTION public.sh_usage_report(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with apps(prefix, app) as (values ('hr\_','hanhala-ruchanit'),('sl\_','schar-limud'),('ya\_','yoman-avoda')),
  nm as materialized (
    select 'hanhala-ruchanit' as app, client_id::text as ukey, 'hr-' || client_id || '@users.hanhala-ruchanit.ygtotlrl-lab.github.io' as login, full_name, md5(client_id::text) as hid from public.hr_users
    union all select 'schar-limud', client_id::text, lower(login), full_name, md5(lower(login)) from public.sl_users
    union all select 'yoman-avoda', client_id::text, lower(login), full_name, md5(lower(login)) from public.ya_users
  ),
  h as (
    select a.app, h.changed_at, h.actor, h.devkind,
      case when h.via = 'gate' and h.table_name = 'hr_clock' then (select coalesce(i.new_row->>'user_key', i.new_row->>'by_key') from public.sh_history i where i.table_name = 'hr_clock' and i.op = 'INSERT' and i.row_key = h.row_key limit 1) end as clock_key,
      case when h.via = 'gate' then 'gate'
           when h.via in ('model', 'db', 'automation') or (h.via is null and h.actor in ('postgres', 'service_role', 'supabase_admin')) then 'model'
           else 'app' end as src
    from public.sh_history h join apps a on h.table_name like a.prefix || '%'
    where h.changed_at >= p_from and h.changed_at < p_to
      and coalesce(h.row_key, '') <> 'last_changed'
      and not (h.table_name like '%\_settings%' and h.row_key like '%@%')
      and h.table_name not like '%\_locks'
      and h.table_name <> 'hr_devices'
      and not (h.op = 'UPDATE' and (h.old_row - 'updated_at') = (h.new_row - 'updated_at'))
  ),
  hg as (
    select app, extract(epoch from date_trunc('hour', changed_at))::bigint / 3600 as hr, src, clock_key,
      case when src = 'app' then lower(actor) end as actor,
      case when clock_key is not null then 'app' when src = 'app' then coalesce(devkind, 'pc') else src end as kind, count(*) as n
    from h group by 1, 2, 3, 4, 5, 6
  ),
  a as (
    select g.app, g.hr, g.kind, g.n,
      case when g.clock_key is not null then coalesce((select n.hid from nm n where n.app = g.app and n.ukey = g.clock_key), md5(g.clock_key))
           when g.src <> 'app' then g.src
           else coalesce((select n.hid from nm n where n.app = g.app and n.login = g.actor limit 1), md5(coalesce(g.actor, '?'))) end as who
    from hg g
  ),
  u as (
    select s.app, extract(epoch from s.hour)::bigint / 3600 as hr, s.devkind as kind, s.active_seconds as sec, s.opens, left(md5(s.device), 10) as dev,
      coalesce((select n.hid from nm n where n.app = s.app and n.ukey = s.user_key), md5(s.user_key)) as who
    from public.sh_usage s where s.hour >= p_from and s.hour < p_to and s.app in (select app from apps)
  ),
  l as (
    select l.app, extract(epoch from date_trunc('hour', l.last_at))::bigint / 3600 as hr, left(md5(l.device), 10) as dev,
      case when l.devname like 'האפליקציה המותקנת%' then 'app' when l.devname ~ '(Windows|Mac|Linux)' then 'pc' else 'mobile' end as kind,
      coalesce((select n.hid from nm n where n.app = l.app and (n.ukey = l.user_key or n.login = lower(l.login)) limit 1), md5(l.user_key)) as who
    from public.sh_logins l where l.last_at >= p_from and l.last_at < p_to and l.app in (select app from apps)
  )
  select json_build_object(
    'a', coalesce((select json_agg(json_build_array(app, who, hr, kind, n)) from a), '[]'::json),
    'u', coalesce((select json_agg(json_build_array(app, who, hr, kind, sec, opens, dev)) from u), '[]'::json),
    'l', coalesce((select json_agg(json_build_array(app, who, hr, kind, dev)) from l), '[]'::json),
    's', coalesce((select json_agg(json_build_array(app, who, seen, dev)) from (
      select s.app, coalesce((select n.hid from nm n where n.app = s.app and n.ukey = s.user_key), md5(s.user_key)) as who, floor(extract(epoch from max(s.last_seen)) * 1000)::bigint as seen, left(md5(s.device), 10) as dev
      from public.sh_usage s where s.last_seen >= now() - interval '4 hours' and s.app in (select app from apps) group by 1, 2, 4) z), '[]'::json),
    'names', (select coalesce(json_object_agg(hid, full_name), '{}'::json) from (select distinct on (hid) hid, full_name from nm order by hid, length(full_name) desc) x),
    'hw', (select coalesce(json_object_agg(left(md5(device), 10), hw), '{}'::json) from (select distinct on (device) device, hw from public.sh_usage where hw is not null order by device, hour desc) y)
  )
$function$;
revoke all on function public.sh_usage_report(timestamp with time zone, timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.sh_usage_report(timestamp with time zone, timestamp with time zone) to service_role;

revoke all on table public.sh_backup from anon, authenticated;
grant all on table public.sh_backup to service_role;
revoke all on sequence public.sh_backup_id_seq from anon, authenticated;
grant usage, select, update on sequence public.sh_backup_id_seq to service_role;
revoke all on table public.sh_history from anon, authenticated;
grant all on table public.sh_history to service_role;
revoke all on sequence public.sh_history_id_seq from anon, authenticated;
grant usage, select, update on sequence public.sh_history_id_seq to authenticated, service_role;
revoke all on table public.sh_keys from anon, authenticated;
grant all on table public.sh_keys to service_role;
revoke all on table public.sh_logins from anon, authenticated;
grant select, insert, update on table public.sh_logins to authenticated;
grant all on table public.sh_logins to service_role;
revoke all on table public.sh_usage from anon, authenticated;
grant all on table public.sh_usage to service_role;
revoke all on table public.sh_push from anon, authenticated;
grant all on table public.sh_push to service_role;
revoke all on sequence public.sh_push_id_seq from anon, authenticated;
grant usage, select, update on sequence public.sh_push_id_seq to authenticated, service_role;
revoke all on table public.sh_sync_log from anon, authenticated;
grant insert on table public.sh_sync_log to authenticated;
grant all on table public.sh_sync_log to service_role;
revoke all on sequence public.sh_sync_log_id_seq from anon, authenticated;
grant usage, select, update on sequence public.sh_sync_log_id_seq to authenticated, service_role;

alter table public.sh_auth_log enable row level security;
alter table public.sh_backup enable row level security;
drop policy if exists sh_backup_insert on public.sh_backup;
-- המכשירים אינם כותבים לגיבוי — הכתיבה רק מהמשימה הלילית (bk_nightly), ולכן אין מדיניות כתיבה.
alter table public.sh_history enable row level security;
alter table public.sh_keys enable row level security;
alter table public.sh_logins enable row level security;
alter table public.sh_push enable row level security;
alter table public.sh_usage enable row level security;
alter table public.sh_sync_log enable row level security;
drop policy if exists sh_sync_log_insert on public.sh_sync_log;
create policy sh_sync_log_insert on public.sh_sync_log as permissive for insert to authenticated with check (( SELECT sh_is_user() AS sh_is_user));

-- הרשמה עצמית — חסומה: נכנס רק חשבון Google, ומשתמש פנימי של כניסה בסיסמה — כשפונקציית הכניסה אישרה את הכתובת שלו
-- ב-sh_signup_allow (טבלה שרק מפתח השירות כותב בה, לשתי דקות): GoTrue כותב את app_metadata רק אחרי ההוספה, ולכן הוא אינו ראיה;
-- כל השאר נדחה (42501). המתג «Allow new users to sign up» נשאר דלוק — כבוי, משתמש חדש אינו נכנס בפעם הראשונה.
-- הבלוק זהה בשלושת הפרויקטים.
create table if not exists public.sh_signup_allow (email text primary key, until timestamptz not null);
revoke all on table public.sh_signup_allow from anon, authenticated;
grant all on table public.sh_signup_allow to service_role;
alter table public.sh_signup_allow enable row level security;
create or replace function public.sh_auth_signup_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare p text := coalesce(new.raw_app_meta_data->>'provider', '');
begin
  if p = 'google' then return new; end if;
  if p = 'email' and exists (select 1 from public.sh_signup_allow a where a.email = lower(new.email) and a.until > now()) then return new; end if;
  raise exception 'signup disabled' using errcode = '42501';
end $$;
revoke all on function public.sh_auth_signup_guard() from public, anon, authenticated;
create or replace trigger sh_auth_signup_guard before insert on auth.users for each row execute function public.sh_auth_signup_guard();

-- cron.schedule בשם קיים מעדכן את המשימה ואינו מוסיף שנייה
-- השעות ב-GMT, שעה עגולה לכל שלב: חיבור טבלאות חדשות ⟵ גיבוי ⟵ פינוי הגיבויים והיומנים ⟵ פינוי המצבות ⟵ פינוי יומן השינויים; בישראל — 02:00 עד 06:00 בחורף, ושעה מאוחר יותר בקיץ
select cron.schedule('sh_history_attach', '0 0 * * *', 'select public.sh_history_attach_missing();');
select cron.schedule('bk_nightly', '0 1 * * *', 'select public.bk_nightly();');
select cron.schedule('bk_retention_daily', '0 2 * * *', 'select public.bk_retention_sweep(30);');
select cron.schedule('sh_sync_log_retention', '0 2 * * *', 'delete from public.sh_sync_log where created_at < now() - interval ''30 days'';');
-- יומן השאילתות של המסד (pg_stat_statements) מתאפס עם פינוי היומנים — כל קריאה שלו כותבת לדיסק לפי גודלו
select cron.schedule('pg_stat_statements_reset', '0 2 * * *', 'select extensions.pg_stat_statements_reset();');
select cron.schedule('cron_run_log_retention', '0 2 * * *', 'delete from cron.job_run_details where start_time < now() - interval ''30 days'' or jobid not in (select jobid from cron.job);');
select cron.schedule('tomb_retention_daily', '0 3 * * *', 'select public.tomb_retention_sweep(90);');
select cron.schedule('sh_history_retention', '0 4 * * *', 'delete from public.sh_history where changed_at < now() - interval ''7 years'';');

-- ── הנהלה רוחנית ──

-- טיוטות הטפסים הציבוריים (טופס הרישום · קבלה לישיבה) — רק דרך השער hr-gate; המפתח — גיבוב של הטופס ומספר הזהות.
create table if not exists public.hr_drafts (
  form text not null,
  key text not null,
  draft jsonb not null,
  updated_at bigint not null,
  constraint hr_drafts_pkey PRIMARY KEY (form, key)
);

-- טופס הרישום הציבורי: טבלת שליחה-בלבד — השליחה, הקריאה והמעקב בשער השרת (hr-gate, במפתח השירות), ול-anon אין בה הרשאה.
-- מספרי זהות, סריקות ומידע רפואי — ולכן אינה במראה, אינה ב-PUSH_TABLES ואינה בגיבוי.
create table if not exists public.hr_enroll (
  client_id text not null,
  created_at timestamp with time zone not null default now(),
  school_year integer not null,
  data jsonb not null,
  files jsonb not null default '{}'::jsonb,
  track jsonb not null default '{}'::jsonb,
  updated_at bigint not null,
  deleted boolean not null default false,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_enroll_pkey PRIMARY KEY (client_id)
);

create table if not exists public.hr_exam_marks (
  client_id text not null,
  session_client_id text not null,
  student_client_id text not null,
  session_date date not null,
  status text,
  minutes smallint,
  note text,
  grade smallint,
  scan text,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_exam_marks_pkey PRIMARY KEY (client_id),
  constraint hr_exam_marks_grade_range CHECK (((grade IS NULL) OR ((grade >= 0) AND (grade <= 100))))
);

create table if not exists public.hr_exams (
  client_id text not null,
  session text not null,
  session_date date not null,
  created_by_client_id text,
  filled_by_name text,
  created_at timestamp with time zone,
  deleted_by text,
  open boolean,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  material text,
  material_file text,
  draft_file text,
  in_report boolean,
  cls text,
  extra boolean not null default false,
  constraint hr_exams_pkey PRIMARY KEY (client_id),
  constraint hr_exams_cls_check CHECK (((cls IS NULL) OR (cls = ANY (ARRAY['a'::text, 'b'::text, 'g'::text])))),
  constraint hr_exams_session_req CHECK ((deleted OR (session <> ''::text)))
);

-- קבלה לישיבה (dapim/intake): טבלת שליחה-בלבד כמו hr_enroll — השליחה, הקריאה והמעקב בשער השרת (hr-gate, mod:'intake').
-- הקבצים — דרך השער, במאגר הפרטי תחת intake/<שנה>/<מזהה>/. המסמכים לצפייה ולחתימה — בדלי הציבורי hr-public, תחת intake/.
create table if not exists public.hr_intake (
  client_id text not null,
  created_at timestamp with time zone not null default now(),
  school_year integer not null,
  data jsonb not null,
  files jsonb not null default '{}'::jsonb,
  track jsonb not null default '{}'::jsonb,
  updated_at bigint not null,
  deleted boolean not null default false,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_intake_pkey PRIMARY KEY (client_id)
);

create table if not exists public.hr_marks (
  client_id text not null,
  session_client_id text not null,
  student_client_id text not null,
  session_date date not null,
  status text,
  minutes smallint,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_marks_pkey PRIMARY KEY (client_id)
);

-- השיבוץ לאסיפת הורים (app/meeting.html · ההגדרה meeting_cfg) — רק דרך השער hr-gate; שעה אחת לרב, ורב אחד פעם אחת לתלמיד.
create table if not exists public.hr_meeting (
  client_id text not null,
  created_at timestamp with time zone not null default now(),
  meet_date date not null,
  student_client_id text not null,
  student_name text,
  cls text,
  staff_id text not null,
  staff_name text,
  slot text not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_meeting_pkey PRIMARY KEY (client_id),
  constraint hr_meeting_slot_check CHECK ((slot ~ '^[0-2][0-9]:[0-5][0-9]$'::text))
);

-- הקבצים (מבחנים, תיק אישי, טופס הרישום וקבלה לישיבה) — במאגר הפרטי hanhala-ruchanit-files שב-GitHub, רק דרך השער hr-gate; אין להם דלי במסד.
-- גיליון הציונים וההנהגה: השדות שהרב ממלא — שורה לכל חודש עברי, תלמיד ושדה. client_id = <חודש>:<תלמיד>:<שדה>.
create table if not exists public.hr_report_vals (
  client_id text not null,
  month text not null,
  student_client_id text not null,
  field text not null,
  value text,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_report_vals_pkey PRIMARY KEY (client_id)
);

-- התיק האישי — שורה לכל אירוע; הקריאה לפי הרשאת הצפייה בתיקים (hr_can_view('files')) והכתיבה לפי העריכה.
create table if not exists public.hr_file_events (
  client_id text not null,
  student_client_id text not null,
  event_date text,
  body text,
  scan text,
  created_by_client_id text,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_file_events_pkey PRIMARY KEY (client_id)
);

create table if not exists public.hr_sessions (
  client_id text not null,
  session text not null,
  session_date date not null,
  created_by_client_id text,
  filled_by_name text,
  created_at timestamp with time zone,
  deleted_by text,
  open boolean,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  constraint hr_sessions_pkey PRIMARY KEY (client_id),
  constraint hr_sessions_session_req CHECK ((deleted OR (session <> ''::text)))
);

create table if not exists public.hr_settings (
  key text not null,
  value text,
  updated_at bigint not null,
  client_id text,
  deleted boolean not null default false,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_settings_pkey PRIMARY KEY (key),
  constraint hr_settings_value_json CHECK (((value IS NULL) OR ((value)::jsonb IS NOT NULL)))
);

create table if not exists public.hr_sleep_marks (
  client_id text not null,
  session_client_id text not null,
  student_client_id text not null,
  session_date date not null,
  status text,
  minutes smallint,
  note text,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_sleep_marks_pkey PRIMARY KEY (client_id)
);

create table if not exists public.hr_sleep_sessions (
  client_id text not null,
  session text not null,
  session_date date not null,
  created_by_client_id text,
  filled_by_name text,
  created_at timestamp with time zone,
  deleted_by text,
  open boolean,
  deleted boolean not null default false,
  updated_at bigint not null,
  deleted_at timestamp with time zone,
  constraint hr_sleep_sessions_pkey PRIMARY KEY (client_id),
  constraint hr_sleep_sessions_session_req CHECK ((deleted OR (session <> ''::text)))
);

create table if not exists public.hr_students_rows (
  client_id text not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  data jsonb not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  constraint hr_students_rows_pkey PRIMARY KEY (client_id),
  constraint hr_students_rows_name_req CHECK ((deleted OR (COALESCE((data ->> 'name'::text), ''::text) <> ''::text)))
);

create table if not exists public.hr_users (
  client_id text not null,
  username text not null,
  full_name text not null,
  role text not null,
  active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at bigint not null,
  pass_salt text,
  pass_fp text,
  pass_rev bigint, -- חותמת הסיסמה: מתחלפת כשהטביעה מתחלפת (hr_users_pass_rev), והרענון בודק אותה
  sort integer,
  notify boolean not null default false,
  constraint hr_users_pkey PRIMARY KEY (client_id),
  constraint hr_users_username_key UNIQUE (username),
  constraint hr_users_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'manager'::text, 'junior'::text])))
);

create index if not exists hr_enroll_year_idx ON public.hr_enroll USING btree (school_year);
create index if not exists hr_exam_marks_date_idx ON public.hr_exam_marks USING btree (session_date DESC);
create index if not exists hr_exam_marks_session_idx ON public.hr_exam_marks USING btree (session_client_id);
create unique index if not exists hr_exam_marks_session_student ON public.hr_exam_marks USING btree (session_client_id, student_client_id);
create index if not exists hr_exam_marks_student_date_idx ON public.hr_exam_marks USING btree (student_client_id, session_date DESC);
create index if not exists hr_exams_date_idx ON public.hr_exams USING btree (session_date DESC);
create index if not exists hr_exams_updated_idx ON public.hr_exams USING btree (updated_at DESC);
create index if not exists hr_intake_year_idx ON public.hr_intake USING btree (school_year);
create index if not exists hr_marks_date_idx ON public.hr_marks USING btree (session_date DESC);
create index if not exists hr_marks_session_idx ON public.hr_marks USING btree (session_client_id);
create unique index if not exists hr_marks_session_student ON public.hr_marks USING btree (session_client_id, student_client_id);
create index if not exists hr_marks_student_date_idx ON public.hr_marks USING btree (student_client_id, session_date DESC);
create unique index if not exists hr_meeting_slot_uq ON public.hr_meeting USING btree (meet_date, staff_id, slot) WHERE (NOT deleted);
create unique index if not exists hr_meeting_staff_uq ON public.hr_meeting USING btree (meet_date, student_client_id, staff_id) WHERE (NOT deleted);
create index if not exists hr_file_events_student_idx ON public.hr_file_events USING btree (student_client_id);
create index if not exists hr_file_events_updated_idx ON public.hr_file_events USING btree (updated_at DESC);
create index if not exists hr_report_vals_month_idx ON public.hr_report_vals USING btree (month);
create index if not exists hr_report_vals_updated_idx ON public.hr_report_vals USING btree (updated_at DESC);
create index if not exists hr_sessions_date_idx ON public.hr_sessions USING btree (session_date DESC);
create index if not exists hr_sessions_session_date_idx ON public.hr_sessions USING btree (session, session_date DESC);
create index if not exists hr_sessions_updated_idx ON public.hr_sessions USING btree (updated_at DESC);
create index if not exists hr_sleep_marks_date_idx ON public.hr_sleep_marks USING btree (session_date DESC);
create index if not exists hr_sleep_marks_session_idx ON public.hr_sleep_marks USING btree (session_client_id);
create unique index if not exists hr_sleep_marks_session_student ON public.hr_sleep_marks USING btree (session_client_id, student_client_id);
create index if not exists hr_sleep_marks_student_date_idx ON public.hr_sleep_marks USING btree (student_client_id, session_date DESC);
create index if not exists hr_sleep_sessions_date_idx ON public.hr_sleep_sessions USING btree (session_date DESC);
create index if not exists hr_sleep_sessions_session_date_idx ON public.hr_sleep_sessions USING btree (session, session_date DESC);
create index if not exists hr_sleep_sessions_updated_idx ON public.hr_sleep_sessions USING btree (updated_at DESC);
create index if not exists hr_students_rows_updated_idx ON public.hr_students_rows USING btree (updated_at DESC);

CREATE OR REPLACE FUNCTION public.hr_is_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.hr_users u
    where u.active is true
      and 'hr-' || lower(regexp_replace(u.client_id, '[^A-Za-z0-9-]', '', 'g')) || '@users.hanhala-ruchanit.ygtotlrl-lab.github.io'
          = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$function$;
revoke all on function public.hr_is_user() from public, anon, authenticated, service_role;
grant execute on function public.hr_is_user() to anon, authenticated, service_role;

-- ההרשאות במסד: מנהל — hr_is_admin; עריכה במודול — hr_can_edit, לפי ההרשאות השמורות (perms) ובלעדיהן ברירת המחדל (DEFAULT_PERMS)
CREATE OR REPLACE FUNCTION public.hr_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.hr_users u
    where u.active is true and u.role = 'admin'
      and 'hr-' || lower(regexp_replace(u.client_id, '[^A-Za-z0-9-]', '', 'g')) || '@users.hanhala-ruchanit.ygtotlrl-lab.github.io'
          = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$function$;
revoke all on function public.hr_is_admin() from public, anon, authenticated, service_role;
grant execute on function public.hr_is_admin() to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.hr_can_edit(p_mod text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select u.role from public.hr_users u
    where u.active is true
      and 'hr-' || lower(regexp_replace(u.client_id, '[^A-Za-z0-9-]', '', 'g')) || '@users.hanhala-ruchanit.ygtotlrl-lab.github.io'
          = lower(coalesce(auth.jwt() ->> 'email', ''))
  ),
  saved as (
    select value::jsonb v from public.hr_settings where key = 'perms' and coalesce(deleted, false) = false
  ),
  dflt as (select '{"students":{"admin":"edit","manager":"edit","junior":"view"},"attend":{"admin":"edit","manager":"edit","junior":"view"},"sleep":{"admin":"edit","manager":"edit","junior":"view"},"exams":{"admin":"edit","manager":"edit","junior":"view"},"reports":{"admin":"edit","manager":"view","junior":"none"},"files":{"admin":"edit","manager":"edit","junior":"none"},"forms":{"admin":"edit","manager":"view","junior":"view"},"settings":{"admin":"edit","manager":"none","junior":"none"}}'::jsonb v)
  select coalesce((select role from me) = 'admin', false)
      or coalesce(
           (select (select v from saved) -> p_mod ->> (select role from me)),
           (select (select v from dflt) -> p_mod ->> (select role from me))
         ) = 'edit'
$function$;
revoke all on function public.hr_can_edit(text) from public, anon, authenticated, service_role;
grant execute on function public.hr_can_edit(text) to authenticated, service_role;

-- צפייה במודול — לקריאה בטבלאות שאינן לכל המשתמשים (התיקים האישיים · שדות הגיליון)
CREATE OR REPLACE FUNCTION public.hr_can_view(p_mod text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select u.role from public.hr_users u
    where u.active is true
      and 'hr-' || lower(regexp_replace(u.client_id, '[^A-Za-z0-9-]', '', 'g')) || '@users.hanhala-ruchanit.ygtotlrl-lab.github.io'
          = lower(coalesce(auth.jwt() ->> 'email', ''))
  ),
  saved as (
    select value::jsonb v from public.hr_settings where key = 'perms' and coalesce(deleted, false) = false
  ),
  dflt as (select '{"students":{"admin":"edit","manager":"edit","junior":"view"},"attend":{"admin":"edit","manager":"edit","junior":"view"},"sleep":{"admin":"edit","manager":"edit","junior":"view"},"exams":{"admin":"edit","manager":"edit","junior":"view"},"reports":{"admin":"edit","manager":"view","junior":"none"},"files":{"admin":"edit","manager":"edit","junior":"none"},"forms":{"admin":"edit","manager":"view","junior":"view"},"settings":{"admin":"edit","manager":"none","junior":"none"}}'::jsonb v)
  select coalesce((select role from me) = 'admin', false)
      or coalesce(
           (select (select v from saved) -> p_mod ->> (select role from me)),
           (select (select v from dflt) -> p_mod ->> (select role from me))
         ) in ('view', 'edit')
$function$;
revoke all on function public.hr_can_view(text) from public, anon, authenticated, service_role;
grant execute on function public.hr_can_view(text) to authenticated, service_role;

-- מפתח בהגדרות ⟵ המודול שהרשאת העריכה בו נדרשת; null — כל משתמש
CREATE OR REPLACE FUNCTION public.hr_settings_mod(p_key text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when p_key in ('last_changed', 'data_era') then null
    when p_key in ('attend_cfg', 'attend_treats') then 'attend'
    when p_key in ('sleep_cfg', 'sleep_treats') then 'sleep'
    when p_key in ('absence_reasons', 'school_year') then 'students'
    when p_key = 'contacts' then 'reports'
    when p_key in ('enroll_form', 'intake_form', 'meeting_cfg', 'meeting_past') then 'forms'
    else 'settings' end
$function$;

-- revoke לפני grant — GRANT מוסיף ואינו מחליף, וטבלה חדשה ב-Supabase נולדת עם DELETE ו-TRUNCATE ל-anon.
revoke all on table public.hr_drafts from anon, authenticated;
grant all on table public.hr_drafts to service_role;
revoke all on table public.hr_enroll from anon, authenticated;
grant insert on table public.hr_enroll to authenticated;
grant all on table public.hr_enroll to service_role;
revoke all on table public.hr_exam_marks from anon, authenticated;
grant select, insert, update on table public.hr_exam_marks to authenticated;
grant all on table public.hr_exam_marks to service_role;
revoke all on table public.hr_exams from anon, authenticated;
grant select, insert, update on table public.hr_exams to authenticated;
grant all on table public.hr_exams to service_role;
revoke all on table public.hr_intake from anon, authenticated;
grant insert on table public.hr_intake to authenticated;
grant all on table public.hr_intake to service_role;
revoke all on table public.hr_marks from anon, authenticated;
grant select, insert, update on table public.hr_marks to authenticated;
grant all on table public.hr_marks to service_role;
revoke all on table public.hr_meeting from anon, authenticated;
grant all on table public.hr_meeting to service_role;
revoke all on table public.hr_file_events from anon, authenticated;
grant select, insert, update on table public.hr_file_events to authenticated;
grant all on table public.hr_file_events to service_role;
revoke all on table public.hr_report_vals from anon, authenticated;
grant select, insert, update on table public.hr_report_vals to authenticated;
grant all on table public.hr_report_vals to service_role;
revoke all on table public.hr_sessions from anon, authenticated;
grant select, insert, update on table public.hr_sessions to authenticated;
grant all on table public.hr_sessions to service_role;
revoke all on table public.hr_settings from anon, authenticated;
grant select, insert, update on table public.hr_settings to authenticated;
grant all on table public.hr_settings to service_role;
revoke all on table public.hr_sleep_marks from anon, authenticated;
grant select, insert, update on table public.hr_sleep_marks to authenticated;
grant all on table public.hr_sleep_marks to service_role;
revoke all on table public.hr_sleep_sessions from anon, authenticated;
grant select, insert, update on table public.hr_sleep_sessions to authenticated;
grant all on table public.hr_sleep_sessions to service_role;
revoke all on table public.hr_students_rows from anon, authenticated;
grant select, insert, update on table public.hr_students_rows to authenticated;
grant all on table public.hr_students_rows to service_role;
revoke all on table public.hr_users from anon, authenticated;
-- הטביעות (pass_salt · pass_fp) אינן נקראות מהלקוח — רק בשרת (hr-auth)
grant select (client_id, username, full_name, role, active, created_at, updated_at, pass_rev, sort, notify) on table public.hr_users to authenticated;
grant insert, update on table public.hr_users to authenticated;
grant all on table public.hr_users to service_role;

alter table public.hr_drafts enable row level security;
alter table public.hr_enroll enable row level security;
alter table public.hr_exam_marks enable row level security;
drop policy if exists hr_exam_marks_users on public.hr_exam_marks;
drop policy if exists hr_exam_marks_read on public.hr_exam_marks;
create policy hr_exam_marks_read on public.hr_exam_marks as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_exam_marks_ins on public.hr_exam_marks;
create policy hr_exam_marks_ins on public.hr_exam_marks as permissive for insert to authenticated with check (( SELECT hr_can_edit('exams'::text)));
drop policy if exists hr_exam_marks_upd on public.hr_exam_marks;
create policy hr_exam_marks_upd on public.hr_exam_marks as permissive for update to authenticated using (( SELECT hr_can_edit('exams'::text))) with check (( SELECT hr_can_edit('exams'::text)));
alter table public.hr_exams enable row level security;
drop policy if exists hr_exams_users on public.hr_exams;
drop policy if exists hr_exams_read on public.hr_exams;
create policy hr_exams_read on public.hr_exams as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_exams_ins on public.hr_exams;
create policy hr_exams_ins on public.hr_exams as permissive for insert to authenticated with check (( SELECT hr_can_edit('exams'::text)));
drop policy if exists hr_exams_upd on public.hr_exams;
create policy hr_exams_upd on public.hr_exams as permissive for update to authenticated using (( SELECT hr_can_edit('exams'::text))) with check (( SELECT hr_can_edit('exams'::text)));
alter table public.hr_intake enable row level security;
alter table public.hr_marks enable row level security;
drop policy if exists hr_marks_users on public.hr_marks;
drop policy if exists hr_marks_read on public.hr_marks;
create policy hr_marks_read on public.hr_marks as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_marks_ins on public.hr_marks;
create policy hr_marks_ins on public.hr_marks as permissive for insert to authenticated with check (( SELECT hr_can_edit('attend'::text)));
drop policy if exists hr_marks_upd on public.hr_marks;
create policy hr_marks_upd on public.hr_marks as permissive for update to authenticated using (( SELECT hr_can_edit('attend'::text))) with check (( SELECT hr_can_edit('attend'::text)));
alter table public.hr_meeting enable row level security;
alter table public.hr_file_events enable row level security;
drop policy if exists hr_file_events_read on public.hr_file_events;
create policy hr_file_events_read on public.hr_file_events as permissive for select to authenticated using (( SELECT hr_can_view('files'::text)));
drop policy if exists hr_file_events_ins on public.hr_file_events;
create policy hr_file_events_ins on public.hr_file_events as permissive for insert to authenticated with check (( SELECT hr_can_edit('files'::text)));
drop policy if exists hr_file_events_upd on public.hr_file_events;
create policy hr_file_events_upd on public.hr_file_events as permissive for update to authenticated using (( SELECT hr_can_edit('files'::text))) with check (( SELECT hr_can_edit('files'::text)));
alter table public.hr_report_vals enable row level security;
drop policy if exists hr_report_vals_users on public.hr_report_vals;
drop policy if exists hr_report_vals_read on public.hr_report_vals;
create policy hr_report_vals_read on public.hr_report_vals as permissive for select to authenticated using (( SELECT hr_can_view('reports'::text)));
drop policy if exists hr_report_vals_ins on public.hr_report_vals;
create policy hr_report_vals_ins on public.hr_report_vals as permissive for insert to authenticated with check (( SELECT hr_can_edit('reports'::text)));
drop policy if exists hr_report_vals_upd on public.hr_report_vals;
create policy hr_report_vals_upd on public.hr_report_vals as permissive for update to authenticated using (( SELECT hr_can_edit('reports'::text))) with check (( SELECT hr_can_edit('reports'::text)));
alter table public.hr_sessions enable row level security;
drop policy if exists hr_sessions_users on public.hr_sessions;
drop policy if exists hr_sessions_read on public.hr_sessions;
create policy hr_sessions_read on public.hr_sessions as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_sessions_ins on public.hr_sessions;
create policy hr_sessions_ins on public.hr_sessions as permissive for insert to authenticated with check (( SELECT hr_can_edit('attend'::text)));
drop policy if exists hr_sessions_upd on public.hr_sessions;
create policy hr_sessions_upd on public.hr_sessions as permissive for update to authenticated using (( SELECT hr_can_edit('attend'::text))) with check (( SELECT hr_can_edit('attend'::text)));
alter table public.hr_settings enable row level security;
drop policy if exists hr_settings_users on public.hr_settings;
drop policy if exists hr_settings_read on public.hr_settings;
create policy hr_settings_read on public.hr_settings as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_settings_ins on public.hr_settings;
create policy hr_settings_ins on public.hr_settings as permissive for insert to authenticated with check ((( SELECT hr_is_user()) AND ((hr_settings_mod(key) IS NULL) OR hr_can_edit(hr_settings_mod(key)))));
drop policy if exists hr_settings_upd on public.hr_settings;
create policy hr_settings_upd on public.hr_settings as permissive for update to authenticated using ((( SELECT hr_is_user()) AND ((hr_settings_mod(key) IS NULL) OR hr_can_edit(hr_settings_mod(key))))) with check ((( SELECT hr_is_user()) AND ((hr_settings_mod(key) IS NULL) OR hr_can_edit(hr_settings_mod(key)))));
alter table public.hr_sleep_marks enable row level security;
drop policy if exists hr_sleep_marks_users on public.hr_sleep_marks;
drop policy if exists hr_sleep_marks_read on public.hr_sleep_marks;
create policy hr_sleep_marks_read on public.hr_sleep_marks as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_sleep_marks_ins on public.hr_sleep_marks;
create policy hr_sleep_marks_ins on public.hr_sleep_marks as permissive for insert to authenticated with check (( SELECT hr_can_edit('sleep'::text)));
drop policy if exists hr_sleep_marks_upd on public.hr_sleep_marks;
create policy hr_sleep_marks_upd on public.hr_sleep_marks as permissive for update to authenticated using (( SELECT hr_can_edit('sleep'::text))) with check (( SELECT hr_can_edit('sleep'::text)));
alter table public.hr_sleep_sessions enable row level security;
drop policy if exists hr_sleep_sessions_users on public.hr_sleep_sessions;
drop policy if exists hr_sleep_sessions_read on public.hr_sleep_sessions;
create policy hr_sleep_sessions_read on public.hr_sleep_sessions as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_sleep_sessions_ins on public.hr_sleep_sessions;
create policy hr_sleep_sessions_ins on public.hr_sleep_sessions as permissive for insert to authenticated with check (( SELECT hr_can_edit('sleep'::text)));
drop policy if exists hr_sleep_sessions_upd on public.hr_sleep_sessions;
create policy hr_sleep_sessions_upd on public.hr_sleep_sessions as permissive for update to authenticated using (( SELECT hr_can_edit('sleep'::text))) with check (( SELECT hr_can_edit('sleep'::text)));
alter table public.hr_students_rows enable row level security;
drop policy if exists hr_students_rows_users on public.hr_students_rows;
drop policy if exists hr_students_rows_read on public.hr_students_rows;
create policy hr_students_rows_read on public.hr_students_rows as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_students_rows_ins on public.hr_students_rows;
create policy hr_students_rows_ins on public.hr_students_rows as permissive for insert to authenticated with check ((( SELECT hr_can_edit('students'::text)) OR ( SELECT hr_can_edit('files'::text))));
drop policy if exists hr_students_rows_upd on public.hr_students_rows;
create policy hr_students_rows_upd on public.hr_students_rows as permissive for update to authenticated using ((( SELECT hr_can_edit('students'::text)) OR ( SELECT hr_can_edit('files'::text)))) with check ((( SELECT hr_can_edit('students'::text)) OR ( SELECT hr_can_edit('files'::text))));
alter table public.hr_users enable row level security;
drop policy if exists hr_users_users on public.hr_users;
drop policy if exists hr_users_read on public.hr_users;
create policy hr_users_read on public.hr_users as permissive for select to authenticated using ((select hr_is_user()));
drop policy if exists hr_users_admin_ins on public.hr_users;
create policy hr_users_admin_ins on public.hr_users as permissive for insert to authenticated with check (( SELECT hr_is_admin()));
drop policy if exists hr_users_admin_upd on public.hr_users;
create policy hr_users_admin_upd on public.hr_users as permissive for update to authenticated using (( SELECT hr_is_admin())) with check (( SELECT hr_is_admin()));

drop trigger if exists hr_drafts_history on public.hr_drafts;
create trigger hr_drafts_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_drafts FOR EACH ROW EXECUTE FUNCTION sh_history_log('key');
drop trigger if exists hr_enroll_history on public.hr_enroll;
create trigger hr_enroll_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_enroll FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists hr_exam_marks_history on public.hr_exam_marks;
create trigger hr_exam_marks_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_exam_marks FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_exam_marks;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_exam_marks FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_exams_history on public.hr_exams;
create trigger hr_exams_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_exams FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_exams;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_exams FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_intake_history on public.hr_intake;
create trigger hr_intake_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_intake FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists hr_marks_history on public.hr_marks;
create trigger hr_marks_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_marks FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_marks;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_marks FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_meeting_history on public.hr_meeting;
create trigger hr_meeting_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_meeting FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists hr_file_events_history on public.hr_file_events;
create trigger hr_file_events_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_file_events FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_file_events;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_file_events FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_report_vals_history on public.hr_report_vals;
create trigger hr_report_vals_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_report_vals FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_report_vals;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_report_vals FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_sessions_history on public.hr_sessions;
create trigger hr_sessions_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_sessions FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_sessions;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_sessions FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_settings_history on public.hr_settings;
create trigger hr_settings_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_settings FOR EACH ROW EXECUTE FUNCTION sh_history_log('key');
drop trigger if exists a_lww_guard on public.hr_settings;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_settings FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_sleep_marks_history on public.hr_sleep_marks;
create trigger hr_sleep_marks_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_sleep_marks FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_sleep_marks;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_sleep_marks FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_sleep_sessions_history on public.hr_sleep_sessions;
create trigger hr_sleep_sessions_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_sleep_sessions FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_sleep_sessions;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_sleep_sessions FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_students_rows_history on public.hr_students_rows;
create trigger hr_students_rows_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_students_rows FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_students_rows;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_students_rows FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();
drop trigger if exists hr_users_history on public.hr_users;
create trigger hr_users_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_users FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
drop trigger if exists a_lww_guard on public.hr_users;
create trigger a_lww_guard BEFORE UPDATE ON public.hr_users FOR EACH ROW EXECUTE FUNCTION sh_lww_guard();

-- הרשימה הלבנה של המכשירים: שורה למכשיר ולמשתמש (טאבלט משותף — שורה לכל משתמש). הכניסה (hr-auth) נותנת סשן רק למכשיר שאושר:
-- approved — מאושר; המפתח שהשרת נותן בכניסה הראשונה (key_hash — הגיבוב בלבד) נבדק בכל כניסה · pending — ממתין לאישור המנהל ·
-- blocked — חסום; user_key '*' — לכל המשתמשים (מכשירי התוקף). מכשיר שאינו מאושר מקבל את התשובה של סיסמה שגויה.
-- ip · org · city — בכל ניסיון, מהשרת. המנהל קורא ומאשר (status · approved_at · approved_by · note בלבד); key_hash אינו נקרא מהלקוח.
create table if not exists public.hr_devices (
  device text not null,
  user_key text not null,
  status text not null default 'pending' check (status in ('approved', 'pending', 'blocked')),
  key_hash text,
  devname text, ua text, ip text, org text, city text,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  approved_at timestamptz, approved_by text, note text,
  primary key (device, user_key)
);
revoke all on table public.hr_devices from anon, authenticated;
grant select (device, user_key, status, devname, ua, ip, org, city, first_at, last_at, approved_at, approved_by, note) on table public.hr_devices to authenticated;
grant update (status, approved_at, approved_by, note) on table public.hr_devices to authenticated;
grant delete on table public.hr_devices to authenticated;
grant all on table public.hr_devices to service_role;
alter table public.hr_devices enable row level security;
drop policy if exists hr_devices_admin_read on public.hr_devices;
create policy hr_devices_admin_read on public.hr_devices as permissive for select to authenticated using ((select hr_is_admin()));
drop policy if exists hr_devices_admin_upd on public.hr_devices;
create policy hr_devices_admin_upd on public.hr_devices as permissive for update to authenticated using ((select hr_is_admin())) with check ((select hr_is_admin()));
drop policy if exists hr_devices_admin_del on public.hr_devices;
create policy hr_devices_admin_del on public.hr_devices as permissive for delete to authenticated using ((select hr_is_admin()));
drop trigger if exists hr_devices_history on public.hr_devices;
create trigger hr_devices_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_devices FOR EACH ROW EXECUTE FUNCTION sh_history_log('device', 'user_key');
-- אישור מחדש של משתמש שכבר היה לו מפתח במכשיר מאפס את המפתח: מכשיר שאיבד אותו (ניקוי הדפדפן) — המנהל מבטל ומאשר, והמכשיר מקבל מפתח חדש בכניסה הבאה;
-- ואישור של משתמש נוסף באותו מכשיר — אינו נוגע במפתח שכבר בו
create or replace function public.hr_devices_rekey() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' and old.key_hash is not null then
    update public.hr_devices set key_hash = null where device = new.device;
  end if;
  return new;
end $$;
drop trigger if exists hr_devices_rekey on public.hr_devices;
create trigger hr_devices_rekey AFTER UPDATE OF status ON public.hr_devices FOR EACH ROW EXECUTE FUNCTION hr_devices_rekey();
revoke all on function public.hr_devices_rekey() from public, anon, authenticated;

-- ── שעון הנוכחות (hr_clock) — ההחתמה נכתבת רק בשרת (hr-clock), במפתח השירות; הקריאה — שלי ושדיווחתי, והמנהל הכל ──
create table if not exists public.hr_clock (
  client_id text primary key,
  user_key text not null,
  by_key text not null,
  kind text not null check (kind in ('in','out')),
  at timestamptz not null default now(),
  lat double precision,
  lng double precision,
  acc double precision,
  dist integer,
  ok boolean not null,
  why text,
  note text,
  device text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  deleted_at timestamptz,
  deleted_by text
);
alter table public.hr_clock add column if not exists files jsonb not null default '[]'::jsonb; -- קבצים מצורפים: clock/<משתמש>/<מזהה>.<סיומת> במאגר הפרטי
alter table public.hr_clock add column if not exists offline boolean not null default false; -- נרשמה בלי רשת: at — השעה בטלפון, created_at — כשהגיעה לשרת
alter table public.hr_clock add column if not exists local_auth boolean not null default false; -- דיווח על רב אחר בלי רשת: הסיסמה שלו נבדקה בטלפון, מול הטביעה שבמכשיר
alter table public.hr_clock add column if not exists remote boolean not null default false; -- החתמה מרחוק: ניסיון שנחסם, ומי שהחתים בחר לשלוח בכל זאת (hr-clock, a=remote) — נספרת ומסומנת
create index if not exists hr_clock_user_at on public.hr_clock (user_key, at);
drop trigger if exists hr_clock_history on public.hr_clock;
create trigger hr_clock_history AFTER INSERT OR DELETE OR UPDATE ON public.hr_clock FOR EACH ROW EXECUTE FUNCTION sh_history_log('client_id');
alter table public.hr_clock enable row level security;
create or replace function public.hr_my_uid() returns text language sql stable security definer set search_path to 'public' as $$
  select u.client_id from public.hr_users u
  where u.active is true
    and 'hr-' || lower(regexp_replace(u.client_id, '[^A-Za-z0-9-]', '', 'g')) || '@users.hanhala-ruchanit.ygtotlrl-lab.github.io'
        = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;
revoke all on function public.hr_my_uid() from public, anon, authenticated, service_role;
grant execute on function public.hr_my_uid() to authenticated, service_role;
revoke all on public.hr_clock from anon, authenticated;
grant select on public.hr_clock to authenticated;
grant all on public.hr_clock to service_role;
create policy hr_clock_read on public.hr_clock as permissive for select to authenticated
  using (user_key = (select hr_my_uid()) or by_key = (select hr_my_uid()) or (select hr_is_admin()));
-- מיקום הישיבה, הרדיוס והדיוק המרבי — clock_cfg ב-hr_settings
insert into public.hr_settings (key, value, client_id, updated_at)
values ('clock_cfg', '{"lat":31.9616259,"lng":34.8199497,"radius":150,"acc":100}'::jsonb, 'k:clock_cfg', (extract(epoch from now())*1000)::bigint)
on conflict (key) do nothing;

-- ── חותמת הסיסמה והתראות האבטחה ──
alter table public.hr_users add column if not exists pass_rev bigint;
CREATE OR REPLACE FUNCTION public.hr_users_pass_rev()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' or new.pass_fp is distinct from old.pass_fp or new.pass_salt is distinct from old.pass_salt then
    new.pass_rev := (extract(epoch from clock_timestamp())*1000)::bigint;
  else
    new.pass_rev := old.pass_rev;
  end if;
  return new;
end $function$;
drop trigger if exists hr_users_pass_rev on public.hr_users;
create trigger hr_users_pass_rev BEFORE INSERT OR UPDATE ON public.hr_users FOR EACH ROW EXECUTE FUNCTION hr_users_pass_rev();

create index if not exists sh_sync_log_fail_uid ON public.sh_sync_log USING btree (((details ->> 'uid'::text)), created_at) WHERE (action = 'login_fail'::text);
create index if not exists sh_sync_log_device ON public.sh_sync_log USING btree (device_id, created_at);

-- התראה לבעלים (sh-gate · kind alert), בשקט של p_quiet לכל מפתח — sh_alert_log
create table if not exists public.sh_alert_log (
  key text primary key,
  at timestamptz not null
);
alter table public.sh_alert_log enable row level security;
revoke all on table public.sh_alert_log from anon, authenticated;
grant all on table public.sh_alert_log to service_role;
CREATE OR REPLACE FUNCTION public.sh_alert(p_app text, p_title text, p_body text, p_key text, p_quiet interval DEFAULT '00:20:00'::interval)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if exists (select 1 from public.sh_alert_log where key = p_key and at > now() - p_quiet) then return; end if;
  insert into public.sh_alert_log(key, at) values (p_key, now()) on conflict (key) do update set at = excluded.at;
  perform net.http_post(
    url := 'https://esnnvjlhsjunfvrqgsaz.supabase.co/functions/v1/sh-gate',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('action', 'hook', 'app', p_app, 'kind', 'alert',
      'hook', (select value #>> '{}' from public.sh_keys where key = 'hook'),
      'title', p_title, 'body', p_body),
    timeout_milliseconds := 20000);
end $function$;
revoke all on function public.sh_alert(text, text, text, text, interval) from public, anon, authenticated;
grant execute on function public.sh_alert(text, text, text, text, interval) to service_role;

-- נעילת כניסה · כניסה ממכשיר חדש
CREATE OR REPLACE FUNCTION public.hr_login_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare who text := coalesce(new.user_name, new.details->>'typed_username', '');
begin
  if coalesce(new.device_id, '') = 'claude-test' then return new; end if;
  if new.action = 'login_fail' and new.key like '%locked%' then
    perform public.sh_alert('hanhala-ruchanit', 'נעילת כניסה', who || ' — יותר מדי ניסיונות שגויים, הכניסה נעולה ל-15 דקות', 'lock:' || who);
  elsif new.action = 'login_ok' and new.user_name is not null then
    if new.device_id is not null and not exists (select 1 from public.sh_sync_log l where l.device_id = new.device_id and l.id <> new.id) then
      perform public.sh_alert('hanhala-ruchanit', 'כניסה ממכשיר חדש', who || ' · מכשיר ' || new.device_id || ' · ' || to_char(new.created_at at time zone 'Asia/Jerusalem', 'DD.MM HH24:MI'), 'newdev:' || new.device_id, interval '1 day');
    end if;
  end if;
  return new;
end $function$;
drop trigger if exists hr_login_alert on public.sh_sync_log;
create trigger hr_login_alert AFTER INSERT ON public.sh_sync_log FOR EACH ROW WHEN ((new.action = ANY (ARRAY['login_ok'::text, 'login_fail'::text]))) EXECUTE FUNCTION hr_login_alert();

-- הדלי הציבורי hr-public — מה שהדפים הציבוריים מציגים: מודעת האסיפה, תמונות המצגת והמסמכים לצפייה; לא מסמך רגיש (אלה — במאגר הפרטי, דרך השער).
-- הקריאה — בכתובת הציבורית, בלי מדיניות קריאה ולכן בלי רשימת קבצים; ההעלאה — רק למי שרשאי לערוך את הטפסים, כמו בממשק, עד 15MB, תמונה או PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('hr-public', 'hr-public', true, 15728640, array['image/*','application/pdf'])
  on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists hr_public_insert on storage.objects;
create policy hr_public_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'hr-public' and (select public.hr_can_edit('forms')));
