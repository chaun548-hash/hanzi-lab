# HANZI LAB 3.0 – activation checklist

The cloud feature is disabled by default; the live main branch remains unchanged until a real project is connected and tested.

1. Create or select a dedicated Supabase project owned by the HANZI LAB administrator. Do not reuse unrelated production databases.
2. Apply supabase/migrations/202612070001_hanzi_cloud.sql to that project. Verify RLS: unauthenticated users cannot read progress; two authenticated test users cannot see/change each other's rows; ordinary users cannot create admin memberships or write public vocabulary.
3. In Authentication > URL Configuration, set Site URL to https://chaun548-hash.github.io/hanzi-lab/ and allow that URL and https://chaun548-hash.github.io/hanzi-lab/?cloud=recovery for callbacks. Enable email provider, email confirmations, password recovery, and configure SMTP/rate limits for public usage. Enable Google provider only after setting up Google OAuth credentials in Supabase (never in GitHub).
4. Fill assets/cloud-config.json with project URL and **publishable** key (sb_publishable_...), enable true; google true only after Google provider tested. Never commit secret keys, service_role keys, passwords, database connection strings or OAuth client secrets. RLS is mandatory even though publishable key is public.
5. Sign in as intended administrator once, obtain exact auth.users UUID, then assign role in SQL: insert into public.hanzi_admins(user_id) values ('UUID') on conflict do nothing; do not assign by a guessed email or UUID.
6. Test email signup/confirmation/login/logout, reset, Google if enabled, offline error handling, same account on two devices, account isolation, revision conflict, local JSON migration and admin publication. Confirm existing HSK 1–6 and Smart Import still work.
7. Merge into main only after checks. Pages builds the pinned Supabase SDK as a same-origin asset. Public vocabulary additions are loaded at page startup; they live in Supabase, not the GitHub JSON. Existing reference vocabulary stays on GitHub. The admin studio adds new shared words; it does not overwrite original HSK content.
8. Existing local profiles remain separate. Export/import progress via Settings for explicit migration. No automatic upload from a local profile occurs. Cloud conflicts require selection of local or remote snapshot; there is no automatic merge. Pending local backup must be exported before destructive replacement. Local browser storage is not protection against a device owner with developer tools.

References:
https://supabase.com/docs/guides/database/postgres/row-level-security
https://supabase.com/docs/guides/getting-started/api-keys
https://supabase.com/docs/guides/auth
