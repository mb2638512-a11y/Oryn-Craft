-- Transactional integration test for the creator social backend.
-- Run with a database owner role in a disposable Supabase database.
-- Both synthetic auth.users rows and all social data are rolled back at the end.

begin;

insert into auth.users (id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
('11111111-1111-4111-8111-111111111111','authenticated','authenticated','oryn-e2e-a@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"E2E Author"}'::jsonb,now(),now()),
('22222222-2222-4222-8222-222222222222','authenticated','authenticated','oryn-e2e-b@example.invalid','',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"E2E Viewer"}'::jsonb,now(),now());

set local role authenticated;

do $$
declare
  author_id uuid := '11111111-1111-4111-8111-111111111111';
  viewer_id uuid := '22222222-2222-4222-8222-222222222222';
  post_id uuid;
  private_post_id uuid;
  board_id uuid;
  views bigint;
  copies bigint;
  copiers bigint;
  notices integer;
  changed integer;
begin
  perform set_config('request.jwt.claim.sub', author_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub',author_id::text,'role','authenticated')::text, true);
  insert into public.profiles(id,display_name) values(author_id,'E2E Author');
  insert into public.creator_posts(user_id,title,prompt_body,visibility)
    values(author_id,'E2E public prompt','A test prompt','public') returning id into post_id;
  insert into public.creator_posts(user_id,title,prompt_body,visibility)
    values(author_id,'E2E private prompt','Private test prompt','private') returning id into private_post_id;

  perform set_config('request.jwt.claim.sub', viewer_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub',viewer_id::text,'role','authenticated')::text, true);
  insert into public.profiles(id,display_name) values(viewer_id,'E2E Viewer');

  if (select count(*) from public.creator_posts where id=post_id) <> 1 then
    raise exception 'FAIL: public post not visible to another signed-in account';
  end if;
  if (select count(*) from public.creator_posts where id=private_post_id) <> 0 then
    raise exception 'FAIL: private post leaked to another account';
  end if;

  insert into public.follows(follower_id,following_id) values(viewer_id,author_id);
  insert into public.post_likes(post_id,user_id) values(post_id,viewer_id);
  insert into public.post_comments(post_id,user_id,body) values(post_id,viewer_id,'E2E comment');
  insert into public.boards(user_id,title) values(viewer_id,'E2E board') returning id into board_id;
  insert into public.board_posts(board_id,post_id,added_by) values(board_id,post_id,viewer_id);
  perform public.record_creator_post_view(post_id);
  perform public.record_creator_post_copy(post_id);

  select m.view_count,m.copy_count,m.unique_copiers into views,copies,copiers
    from public.get_creator_post_metrics(array[post_id]) m;
  if views <> 1 or copies <> 1 or copiers <> 1 then
    raise exception 'FAIL: analytics mismatch (views %, copies %, unique %)',views,copies,copiers;
  end if;

  perform set_config('request.jwt.claim.sub', author_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub',author_id::text,'role','authenticated')::text, true);
  select count(*) into notices from public.notifications where recipient_id=author_id;
  if notices <> 3 then raise exception 'FAIL: expected 3 notifications, got %',notices; end if;

  perform set_config('request.jwt.claim.sub', viewer_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub',viewer_id::text,'role','authenticated')::text, true);
  update public.creator_posts set title='Unauthorized edit' where id=post_id;
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'FAIL: viewer edited another creator post'; end if;

  begin
    insert into public.follows(follower_id,following_id) values(viewer_id,viewer_id);
    raise exception 'FAIL: self-follow was accepted';
  exception when check_violation then
    null;
  end;

  perform set_config('request.jwt.claim.sub', author_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub',author_id::text,'role','authenticated')::text, true);
  perform public.record_creator_post_view(post_id);
  perform public.record_creator_post_copy(post_id);
  select m.view_count,m.copy_count,m.unique_copiers into views,copies,copiers
    from public.get_creator_post_metrics(array[post_id]) m;
  if views <> 1 or copies <> 1 or copiers <> 1 then
    raise exception 'FAIL: creator self activity was counted';
  end if;
end $$;

rollback;

select 'PASS: RLS, visibility, follows, likes, comments, notifications, boards, analytics, owner exclusion and self-follow protection' as e2e_database_test;
