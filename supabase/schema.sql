-- ==========================================================================
-- AQM FITNESS: database en toegangsregels
-- Eén keer uitvoeren in Supabase: SQL Editor > New query > plakken > Run
--
-- Uitgangspunt: niemand mag iets, tenzij hieronder toegang gegeven wordt.
-- Een sporter ziet eigen gegevens, een coach die van de eigen sporters.
-- ==========================================================================

begin;

-- --------------------------------------------------------------------------
-- TABELLEN
-- --------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  first_name  text not null default '',
  last_name   text not null default '',
  dob         date,
  role        text not null default 'client' check (role in ('client', 'coach')),
  coach_code  text unique,
  coach_id    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Eigen oefeningen van een coach, plus aanpassingen aan standaardoefeningen
-- (zelfde id als het origineel; hidden = verwijderd uit de lijst)
create table public.exercises (
  owner_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  id            text not null,
  name          text not null default '',
  categories    text[] not null default '{}',
  instructions  text not null default '',
  video_url     text not null default '',
  hidden        boolean not null default false,
  primary key (owner_id, id)
);

create table public.favorite_exercises (
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  exercise_id  text not null,
  primary key (user_id, exercise_id)
);

create table public.custom_categories (
  user_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name     text not null,
  primary key (user_id, name)
);

create table public.templates (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.profiles (id) on delete cascade,
  name        text not null,
  exercises   jsonb not null default '[]',
  created_at  timestamptz not null default now()
);

create table public.workouts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name          text not null,
  performed_at  timestamptz not null default now(),
  duration      text not null default '00:00',
  exercises     jsonb not null default '[]'
);

create table public.sessions (
  id            uuid primary key default gen_random_uuid(),
  coach_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  client_id     uuid not null references public.profiles (id) on delete cascade,
  session_date  date not null,
  session_time  time not null,
  type          text not null
);

create table public.master_templates (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name            text not null,
  exercises       jsonb not null default '[]',
  shared_by_name  text,
  created_at      timestamptz not null default now()
);

create index on public.profiles (coach_id);
create index on public.templates (client_id);
create index on public.workouts (user_id, performed_at desc);
create index on public.sessions (coach_id, session_date);
create index on public.sessions (client_id, session_date);
create index on public.master_templates (owner_id);

-- --------------------------------------------------------------------------
-- HULPFUNCTIES voor de regels (security definer voorkomt eindeloze lussen)
-- --------------------------------------------------------------------------
create function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create function public.my_coach_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select coach_id from public.profiles where id = auth.uid()
$$;

create function public.is_my_client(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = person and coach_id = auth.uid()
  )
$$;

-- --------------------------------------------------------------------------
-- PROFIEL AANMAKEN BIJ REGISTRATIE
-- --------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  chosen_role text := case when new.raw_user_meta_data ->> 'role' = 'coach' then 'coach' else 'client' end;
begin
  insert into public.profiles (id, email, first_name, last_name, dob, role, coach_code)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    nullif(new.raw_user_meta_data ->> 'dob', '')::date,
    chosen_role,
    case when chosen_role = 'coach'
      then 'COACH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
    end
  );
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.handle_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_email_change();

-- --------------------------------------------------------------------------
-- ACTIES die niet rechtstreeks op de tabel mogen
-- --------------------------------------------------------------------------
-- Sporter koppelt zich met de code van een coach
create function public.link_coach(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  found_coach uuid;
begin
  if public.my_role() is distinct from 'client' then return false; end if;

  select id into found_coach from public.profiles
  where role = 'coach' and coach_code = upper(trim(code));

  if found_coach is null then return false; end if;

  update public.profiles set coach_id = found_coach where id = auth.uid();
  return true;
end
$$;

-- Sporter of coach verbreekt de koppeling; geplande sessies vervallen
create function public.unlink_coach(client uuid default auth.uid()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  old_coach uuid;
begin
  select coach_id into old_coach from public.profiles where id = client;

  if old_coach is null or (client <> auth.uid() and old_coach <> auth.uid()) then
    return;
  end if;

  update public.profiles set coach_id = null where id = client;
  delete from public.sessions
  where coach_id = old_coach and client_id = client and session_date >= current_date;
end
$$;

-- Coach stuurt een kopie van een master schema naar een collega
create function public.share_master_template(template uuid, recipient text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if public.my_role() is distinct from 'coach' then return false; end if;

  select id into target from public.profiles
  where role = 'coach' and id <> auth.uid()
    and (coach_code = upper(trim(recipient)) or lower(email) = lower(trim(recipient)));

  if target is null then return false; end if;

  insert into public.master_templates (owner_id, name, exercises, shared_by_name)
  select target, t.name, t.exercises, trim(p.first_name || ' ' || p.last_name)
  from public.master_templates t
  join public.profiles p on p.id = t.owner_id
  where t.id = template and t.owner_id = auth.uid();

  return found;
end
$$;

-- Account met alle gegevens verwijderen (GDPR)
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

-- --------------------------------------------------------------------------
-- RECHTEN: enkel ingelogde gebruikers, nooit anonieme bezoekers
-- --------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant usage on schema public to authenticated;

grant select on public.profiles to authenticated;
-- rol, coachcode, koppeling en e-mail kan niemand zelf aanpassen
grant update (first_name, last_name, dob) on public.profiles to authenticated;

grant select, insert, update, delete on
  public.exercises,
  public.favorite_exercises,
  public.custom_categories,
  public.templates,
  public.workouts,
  public.sessions,
  public.master_templates
to authenticated;

grant execute on function
  public.my_role(),
  public.my_coach_id(),
  public.is_my_client(uuid),
  public.link_coach(text),
  public.unlink_coach(uuid),
  public.share_master_template(uuid, text),
  public.delete_my_account()
to authenticated;

-- --------------------------------------------------------------------------
-- TOEGANGSREGELS (Row Level Security)
-- --------------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.exercises          enable row level security;
alter table public.favorite_exercises enable row level security;
alter table public.custom_categories  enable row level security;
alter table public.templates          enable row level security;
alter table public.workouts           enable row level security;
alter table public.sessions           enable row level security;
alter table public.master_templates   enable row level security;

create policy "eigen profiel, eigen sporters en eigen coach zien" on public.profiles
  for select to authenticated
  using (id = auth.uid() or coach_id = auth.uid() or id = public.my_coach_id());

create policy "eigen profiel wijzigen" on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "oefeningen van jezelf en je coach zien" on public.exercises
  for select to authenticated
  using (owner_id = auth.uid() or owner_id = public.my_coach_id());

create policy "eigen oefeningen toevoegen" on public.exercises
  for insert to authenticated with check (owner_id = auth.uid());

create policy "eigen oefeningen wijzigen" on public.exercises
  for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "eigen oefeningen verwijderen" on public.exercises
  for delete to authenticated using (owner_id = auth.uid());

create policy "eigen favorieten" on public.favorite_exercises
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "eigen categorieen" on public.custom_categories
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "schemas van jezelf of je sporter" on public.templates
  for all to authenticated
  using (client_id = auth.uid() or public.is_my_client(client_id))
  with check (client_id = auth.uid() or public.is_my_client(client_id));

create policy "eigen workouts beheren" on public.workouts
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "coach bekijkt workouts van eigen sporters" on public.workouts
  for select to authenticated using (public.is_my_client(user_id));

create policy "sessies bekijken" on public.sessions
  for select to authenticated
  using (coach_id = auth.uid() or client_id = auth.uid());

create policy "coach plant sessies" on public.sessions
  for insert to authenticated
  with check (coach_id = auth.uid() and public.is_my_client(client_id));

create policy "coach wijzigt sessies" on public.sessions
  for update to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and public.is_my_client(client_id));

create policy "coach verwijdert sessies" on public.sessions
  for delete to authenticated using (coach_id = auth.uid());

create policy "eigen master schemas" on public.master_templates
  for all to authenticated
  using (owner_id = auth.uid() and public.my_role() = 'coach')
  with check (owner_id = auth.uid() and public.my_role() = 'coach');

commit;
