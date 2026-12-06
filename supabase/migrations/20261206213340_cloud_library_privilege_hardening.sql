-- Tighten the cloud library Data API surface: no anonymous or PUBLIC table privileges.
revoke all privileges on table public.prompt_library from anon, public;
revoke all privileges on table public.prompt_library_versions from anon, public;

grant select, insert, update, delete on table public.prompt_library to authenticated;
grant select, insert, delete on table public.prompt_library_versions to authenticated;

revoke all privileges on function public.publish_library_prompt(uuid) from anon, public;
grant execute on function public.publish_library_prompt(uuid) to authenticated;
