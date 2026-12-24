-- Allow authenticated users to manage only their own proof metadata.
-- The mobile client inserts the row, writes its storage_path, and reads the row
-- back; the review Edge Function uses the same user's JWT for select/update.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.proofs to authenticated;
revoke all on table public.proofs from anon, public;

alter table public.proofs enable row level security;

drop policy if exists proofs_select_own_komore on public.proofs;
create policy proofs_select_own_komore on public.proofs
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists proofs_insert_own_komore on public.proofs;
create policy proofs_insert_own_komore on public.proofs
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists proofs_update_own_komore on public.proofs;
create policy proofs_update_own_komore on public.proofs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists proofs_delete_own_komore on public.proofs;
create policy proofs_delete_own_komore on public.proofs
  for delete to authenticated
  using (user_id = (select auth.uid()));
