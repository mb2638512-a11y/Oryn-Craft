-- Explicit least-privilege grants; remove any broader default grants.
revoke all privileges on table public.prompt_library from anon, authenticated, public;
revoke all privileges on table public.prompt_library_versions from anon, authenticated, public;
grant select, insert, update, delete on table public.prompt_library to authenticated;
grant select, insert, delete on table public.prompt_library_versions to authenticated;
revoke all privileges on function public.publish_library_prompt(uuid) from anon, authenticated, public;
grant execute on function public.publish_library_prompt(uuid) to authenticated;
