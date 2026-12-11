-- Feedback agent (Stavros 2026-12-11): members send site feedback, Claude triages it, the owner approves or
-- skips, approved items get built, and the member is told automatically when theirs is live.
--
-- Status flow: new -> triaged -> approved -> live      (or triaged -> skipped)
-- Service role only, like every member table.

create table if not exists public.member_feedback (
  id              bigint generated always as identity primary key,
  member_id       text not null,
  email           text,
  page            text,
  body            text not null check (length(body) between 3 and 2000),
  kind            text check (kind in ('bug', 'idea', 'question', 'noise')),
  priority        text check (priority in ('high', 'medium', 'low')),
  summary         text,
  suggested_reply text,
  status          text not null default 'new' check (status in ('new', 'triaged', 'approved', 'skipped', 'live')),
  owner_note      text,
  created_at      timestamptz not null default now(),
  triaged_at      timestamptz,
  decided_at      timestamptz,
  live_at         timestamptz,
  notified_at     timestamptz,
  seen_at         timestamptz
);
create index if not exists member_feedback_status on public.member_feedback (status, created_at desc);
create index if not exists member_feedback_member on public.member_feedback (member_id, created_at desc);

alter table public.member_feedback enable row level security;
revoke all on public.member_feedback from anon, authenticated;
drop policy if exists service_role_all on public.member_feedback;
create policy service_role_all on public.member_feedback for all to service_role using (true) with check (true);
