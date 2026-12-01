# School Management System

The project contains the original Spring Boot application for local development and a Vite web app prepared for one school's online use. The online app uses Supabase for administrator sign-in and persistent student, attendance, and marks records, with database row-level security (RLS); Vercel hosts the web app.

## Online setup

You create and control the provider accounts and credentials. No provider account, admin user, password, API key, or public deployment has been created for you.

### 1. Create the Supabase project

Create a Supabase project and open its SQL Editor. Run both migration files in `supabase/migrations` in filename order:

1. `20261201000000_student_management.sql` creates the students table and enforces unique email addresses.
2. `20261201000001_school_records.sql` creates attendance and marks tables linked to students.

Both migrations enable row-level security and grant records access only to authenticated users whose trusted `app_metadata.role` is `admin`.

In Supabase Authentication settings, disable public sign-ups. Under Authentication > Users, create your administrator account with your own email and password. Then run this in the SQL Editor, replacing the email with the exact administrator email:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where lower(email) = lower('you@example.com');
```

Confirm that the query updated one row, then sign in to the app with that account. The frontend checks the admin role for the interface, and the database RLS policy independently enforces it for every records request.

### 2. Run the web app locally

Install Node.js 20 or later. From the repository root, copy the example environment file and fill it with the Supabase project URL and the project's **public anon/publishable key** from Project Settings > API:

```powershell
Copy-Item frontend\.env.example frontend\.env.local
notepad frontend\.env.local
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite. `.env.local` is ignored by Git. Never use a Supabase `service_role` or secret key in this frontend; Vite variables are included in browser code. The anon/publishable key is intended to be public, and the RLS policies are what protect the records.

### 3. Deploy the web app on Vercel

Push this repository to GitHub and import it into your Vercel account. Set the Vercel project's **Root Directory** to `frontend`. Vercel will use the included `frontend/vercel.json` (`npm install`, `npm run build`, output `dist`). Add these environment variables in the Vercel project settings for Production and Preview:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
```

Deploy from Vercel. It will provide the online URL. Add that URL to Supabase Authentication > URL Configuration as the Site URL and an allowed redirect URL. This repository is prepared for deployment, but the project has not been deployed and no live URL exists yet.

### Where online data lives

Student, attendance, and marks records are stored in the Supabase Postgres database, not in Vercel. They persist across app restarts and deployments. Authentication accounts and passwords are managed by Supabase Auth; the app does not set or store an administrator password itself.

This online setup is for one school administrator workspace; it does not yet include multiple staff roles, parent/student portals, fees, or billing. Get school approval and confirm privacy/data-protection requirements before entering real student information.

## Original Spring Boot app

The existing Java app can still be run locally from `StudentManagmentApplication` with `.\mvnw.cmd spring-boot:run`. It uses an in-memory H2 database by default and is separate from the Vercel/Supabase web app. Do not expose its legacy API endpoints publicly without adding authentication and authorization.
