-- Transactional integration test for the Firebase-only creator backend.
-- Run against a disposable Supabase database or manually; all rows are rolled back.
-- Exercises Firebase UID -> internal profile UUID mapping and app RLS policies.
begin;
set local role authenticated;

do $$
declare
  author_id uuid;
  viewer_id uuid;
  post_id uuid;
  private_post_id uuid;
  board_id uuid;
  v_prompt_id uuid;
  published_post_id uuid;
  views bigint;
  copies bigint;
  copiers bigint;
  notices integer;
  changed integer;
begin
  -- New Firebase identity: the function must create a profile without a
  -- corresponding auth.users row, then resolve that mapping for RLS.
  perform set_config('request.jwt.claims',
    json_build_object('sub','firebase-e2e-author','role','authenticated',
      'email','firebase-e2e-author@example.invalid','email_verified',true,
      'name','E2E Author')::text, true);
  author_id := public.get_or_create_app_user_id();
  if author_id is null or not exists(select 1 from public.profiles where id=author_id) then
    raise exception 'FAIL: new Firebase author profile was not created';
  end if;
  if public.current_app_user_id() <> author_id then
    raise exception 'FAIL: author Firebase UID mapping did not resolve';
  end if;

  insert into public.creator_posts(user_id,title,prompt_body,visibility)
    values(author_id,'E2E public prompt','A test prompt','public') returning id into post_id;
  insert into public.creator_posts(user_id,title,prompt_body,visibility)
    values(author_id,'E2E private prompt','Private test prompt','private') returning id into private_post_id;

  -- Cloud Prompt Library create/version/publish.
  insert into public.prompt_library(owner_id,title,prompt_body,category,tags,negative_prompt,attachments,collection)
    values(author_id,'E2E cloud prompt','Cloud prompt body','Testing',array['e2e'],'', '[]'::jsonb,'E2E')
    returning id into v_prompt_id;
  insert into public.prompt_library_versions(prompt_id,owner_id,title,prompt_body,category,tags,negative_prompt)
    values(v_prompt_id,author_id,'E2E cloud prompt v1','Cloud prompt body','Testing',array['e2e'],'');
  published_post_id := public.publish_library_prompt(v_prompt_id);
  if published_post_id is null then raise exception 'FAIL: cloud prompt publish did not return a post'; end if;

  -- Second Firebase identity.
  perform set_config('request.jwt.claims',
    json_build_object('sub','firebase-e2e-viewer','role','authenticated',
      'email','firebase-e2e-viewer@example.invalid','email_verified',true,
      'name','E2E Viewer')::text, true);
  viewer_id := public.get_or_create_app_user_id();
  if viewer_id is null or viewer_id = author_id then
    raise exception 'FAIL: second Firebase identity did not get a distinct profile';
  end if;

  if (select count(*) from public.creator_posts where id=post_id) <> 1 then
    raise exception 'FAIL: public post not visible to another signed-in Firebase account';
  end if;
  if (select count(*) from public.creator_posts where id=private_post_id) <> 0 then
    raise exception 'FAIL: private post leaked to another account';
  end if;
  if (select count(*) from public.prompt_library where id=v_prompt_id) <> 0 then
    raise exception 'FAIL: private cloud prompt leaked to another account';
  end if;
  if (select count(*) from public.prompt_library_versions where prompt_id=v_prompt_id) <> 0 then
    raise exception 'FAIL: private prompt version leaked to another account';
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

  -- Follow, like and comment should generate three creator notifications.
  perform set_config('request.jwt.claims',
    json_build_object('sub','firebase-e2e-author','role','authenticated',
      'email','firebase-e2e-author@example.invalid','email_verified',true,
      'name','E2E Author')::text, true);
  select count(*) into notices from public.notifications where recipient_id=author_id;
  if notices <> 3 then raise exception 'FAIL: expected 3 notifications, got %',notices; end if;

  -- A viewer cannot edit another creator's post.
  perform set_config('request.jwt.claims',
    json_build_object('sub','firebase-e2e-viewer','role','authenticated',
      'email','firebase-e2e-viewer@example.invalid','email_verified',true,
      'name','E2E Viewer')::text, true);
  update public.creator_posts set title='Unauthorized edit' where id=post_id;
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'FAIL: viewer edited another creator post'; end if;

  -- Blocking hides a creator's posts from the blocker.
  insert into public.user_blocks(blocker_id,blocked_id) values(viewer_id,author_id);
  if (select count(*) from public.creator_posts where id=post_id) <> 0 then
    raise exception 'FAIL: blocked creator post remained visible';
  end if;
  delete from public.user_blocks where blocker_id=viewer_id and blocked_id=author_id;
  if (select count(*) from public.creator_posts where id=post_id) <> 1 then
    raise exception 'FAIL: creator post did not reappear after unblock';
  end if;

  -- A user cannot follow themselves.
  begin
    insert into public.follows(follower_id,following_id) values(viewer_id,viewer_id);
    raise exception 'FAIL: self-follow was accepted';
  exception when check_violation then
    null;
  end;

  -- Creator self activity is excluded from public analytics.
  perform set_config('request.jwt.claims',
    json_build_object('sub','firebase-e2e-author','role','authenticated',
      'email','firebase-e2e-author@example.invalid','email_verified',true,
      'name','E2E Author')::text, true);
  perform public.record_creator_post_view(post_id);
  perform public.record_creator_post_copy(post_id);
  select m.view_count,m.copy_count,m.unique_copiers into views,copies,copiers
    from public.get_creator_post_metrics(array[post_id]) m;
  if views <> 1 or copies <> 1 or copiers <> 1 then
    raise exception 'FAIL: creator self activity was counted';
  end if;
end $$;

rollback;
select 'PASS: Firebase identity mapping, profile creation, cloud library privacy/version/publish, RLS, follows, likes, comments, boards, notifications, block/unblock, analytics and self-follow protection' as e2e_database_test;
