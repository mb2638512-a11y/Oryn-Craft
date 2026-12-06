drop policy if exists "Users can create their own prompt versions" on public.prompt_library_versions;
create policy "Users can create their own prompt versions"
  on public.prompt_library_versions for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.prompt_library p
      where p.id = prompt_id and p.owner_id = (select auth.uid())
    )
  );
