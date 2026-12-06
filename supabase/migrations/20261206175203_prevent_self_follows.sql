-- Prevent self-follow relationships at the database boundary.
-- The client also validates this, but the constraint protects direct API callers.
alter table public.follows
  add constraint follows_no_self_follow
  check (follower_id <> following_id);
