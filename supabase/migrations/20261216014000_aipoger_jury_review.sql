-- AIPOGER 評審團
-- Apply this manually in the Supabase SQL editor. Do not run it against
-- production until the owner confirms. Statements are safe to re-run.

alter table public.listen_bar_tracks
  add column if not exists is_instrumental boolean not null default false;

comment on column public.listen_bar_tracks.is_instrumental is
  '純音樂。Waives the required lyrics field and is never selected by AIPOGER 評審團.';

create or replace function public.aipoger_jury_require_submission_lyrics()
returns trigger
language plpgsql
as $$
begin
  if new.source = 'community'
     and coalesce(new.work_kind, 'single') <> 'album'
     and coalesce(new.is_instrumental, false) = false
     and coalesce(length(btrim(new.lyrics)), 0) = 0 then
    raise exception 'LYRICS_REQUIRED' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists aipoger_jury_require_submission_lyrics on public.listen_bar_tracks;
create trigger aipoger_jury_require_submission_lyrics
before insert on public.listen_bar_tracks
for each row
execute function public.aipoger_jury_require_submission_lyrics();

alter table public.listen_bar_track_comments
  add column if not exists is_jury boolean not null default false;

alter table public.listen_bar_track_comments
  drop constraint if exists listen_bar_track_comments_jury_has_no_member;
alter table public.listen_bar_track_comments
  add constraint listen_bar_track_comments_jury_has_no_member
  check (is_jury = false or user_id is null);

comment on column public.listen_bar_track_comments.is_jury is
  'AIPOGER 評審團 comment. user_id stays null, so existing credit and showtime reviewer counts (which require a member user_id) do not include it.';

create table if not exists public.aipoger_jury_drafts (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.listen_bar_tracks(id) on delete cascade,
  batch_date date not null,
  status text not null default 'draft',
  lyrics_source text not null,
  lyrics_text text not null,
  quoted_line text not null,
  comment_text text not null,
  song_title text not null default '',
  song_url text not null default '',
  cover_url text,
  scheduled_publish_at timestamptz,
  published_comment_id uuid references public.listen_bar_track_comments(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aipoger_jury_drafts_status_check check (status in ('draft', 'approved', 'rejected', 'published', 'expired')),
  constraint aipoger_jury_drafts_source_check check (lyrics_source in ('submission', 'youtube', 'suno')),
  constraint aipoger_jury_drafts_comment_length check (char_length(comment_text) between 1 and 280)
);

create unique index if not exists aipoger_jury_drafts_track_uidx
  on public.aipoger_jury_drafts (track_id);
create index if not exists aipoger_jury_drafts_batch_idx
  on public.aipoger_jury_drafts (batch_date, status);

alter table public.aipoger_jury_drafts enable row level security;
revoke all on table public.aipoger_jury_drafts from public, anon, authenticated;
grant select, insert, update, delete on table public.aipoger_jury_drafts to service_role;

comment on table public.aipoger_jury_drafts is
  'Daily AIPOGER 評審團 lyric-comment drafts. Service role only. Not a score, credit, quota, or ranking input.';
