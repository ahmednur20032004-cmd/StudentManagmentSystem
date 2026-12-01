create table if not exists public.attendance_records (
    id uuid primary key default gen_random_uuid(),
    student_id uuid not null references public.students(id) on delete cascade,
    attendance_date date not null,
    status text not null check (status in ('Present', 'Absent')),
    created_at timestamptz not null default now(),
    unique (student_id, attendance_date)
);

create index if not exists attendance_records_date_idx
    on public.attendance_records (attendance_date);

create table if not exists public.marks (
    id uuid primary key default gen_random_uuid(),
    student_id uuid not null references public.students(id) on delete cascade,
    subject text not null check (char_length(trim(subject)) between 1 and 100),
    marks_obtained numeric(7, 2) not null check (marks_obtained >= 0),
    max_marks numeric(7, 2) not null check (max_marks > 0),
    assessment_date date not null default current_date,
    created_at timestamptz not null default now(),
    check (marks_obtained <= max_marks)
);

create index if not exists marks_student_assessment_date_idx
    on public.marks (student_id, assessment_date desc);

alter table public.attendance_records enable row level security;
alter table public.marks enable row level security;

revoke all on table public.attendance_records, public.marks from anon, authenticated;
grant select, insert, update, delete on table public.attendance_records, public.marks to authenticated;

drop policy if exists "Only administrators can manage attendance" on public.attendance_records;
create policy "Only administrators can manage attendance"
    on public.attendance_records
    as permissive
    for all
    to authenticated
    using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
    with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Only administrators can manage marks" on public.marks;
create policy "Only administrators can manage marks"
    on public.marks
    as permissive
    for all
    to authenticated
    using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
    with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
