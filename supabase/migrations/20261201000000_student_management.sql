create table if not exists public.students (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(trim(name)) between 1 and 120),
    email text not null check (char_length(trim(email)) between 3 and 160),
    roll_number text not null check (char_length(trim(roll_number)) between 1 and 40),
    class_name text not null check (char_length(trim(class_name)) between 1 and 80),
    created_at timestamptz not null default now()
);

create unique index if not exists students_email_lower_unique
    on public.students (lower(trim(email)));

alter table public.students enable row level security;

revoke all on table public.students from anon, authenticated;
grant select, insert, update, delete on table public.students to authenticated;

create policy "Only administrators can manage students"
    on public.students
    as permissive
    for all
    to authenticated
    using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
    with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
