-- Safe to run again (if not exists / drop if exists / or replace).
-- Tasks where the student writes a prompt and a real model answers (kind = 'prompt'). The edge function
-- `prompt-task` sends the prompt through `llm` (its models, monthly limit and usage), keeps every prompt with its
-- answer here and grades it by the teacher's criteria. Grading has its own daily limit.

alter table public.lms_tasks drop constraint if exists lms_tasks_kind_check;
alter table public.lms_tasks add constraint lms_tasks_kind_check check (kind in ('code', 'predict', 'local', 'choice', 'explain', 'prompt'));

alter table public.lms_llm_settings
  add column if not exists prompt_grade_daily_limit int not null default 30 check (prompt_grade_daily_limit >= 0);

-- ---------------------------------------------------------------- prompts with answers

create table if not exists public.lms_prompt_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  task_id uuid not null references public.lms_tasks on delete cascade,
  prompt text not null,
  reply text not null,
  model text not null,
  -- {"criteria": [{"name", "must", "ok", "comment"}], "advice": "…"}; null until graded
  grade jsonb,
  passed boolean,
  -- when grading started; a row with this and no grade is being graded right now
  graded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists lms_prompt_runs_user_task on public.lms_prompt_runs (user_id, task_id, created_at);
create index if not exists lms_prompt_runs_user_graded on public.lms_prompt_runs (user_id, graded_at);

-- written only by the edge function (service role): the answer that is graded is the one the model really gave
alter table public.lms_prompt_runs enable row level security;
drop policy if exists "students read own prompt runs, teachers all" on public.lms_prompt_runs;
create policy "students read own prompt runs, teachers all" on public.lms_prompt_runs
  for select to authenticated using (user_id = auth.uid() or public.lms_is_teacher());

-- Takes one prompt for grading: 'ok', 'daily' (limit used up) or 'taken' (graded, being graded or not this user's).
-- An unfinished grading can be taken again after two minutes. A null daily_limit means no limit (the teacher).
create or replace function public.lms_claim_prompt_grade(p_run uuid, p_user uuid, daily_limit int) returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('lms_prompt_grade' || p_user::text));
  if (select count(*) from public.lms_prompt_runs
      where user_id = p_user and graded_at >= public.lms_today_start()) >= daily_limit then
    return 'daily';
  end if;
  update public.lms_prompt_runs set graded_at = now()
    where id = p_run and user_id = p_user and grade is null
      and (graded_at is null or graded_at < now() - interval '2 minutes');
  return case when found then 'ok' else 'taken' end;
end;
$$;

-- ---------------------------------------------------------------- what the student may see

-- as in …_lms_bajtek.sql, plus graded prompts
create or replace function public.lms_my_ai_usage() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.lms_llm_settings;
  teacher boolean := public.lms_is_teacher();
  my_email text;
  override numeric;
begin
  if auth.uid() is null then
    return null;
  end if;
  select * into s from public.lms_llm_settings where id = 1;
  select lower(email) into my_email from auth.users where id = auth.uid();
  select monthly_limit_usd into override from public.lms_llm_limits where email = my_email;
  return jsonb_build_object(
    'explain', jsonb_build_object(
      'used', public.lms_explain_used_today(auth.uid()),
      'limit', case when teacher then s.explain_teacher_daily_limit else s.explain_daily_limit end),
    'assistant', jsonb_build_object(
      'enabled', coalesce(s.assistant_enabled, false),
      'used', (select count(*) from public.lms_assistant_usage
               where user_id = auth.uid() and created_at >= public.lms_today_start()),
      'limit', s.assistant_daily_limit),
    'bajtek', jsonb_build_object(
      'enabled', coalesce(s.bajtek_enabled, false),
      'used', (select count(*) from public.lms_bajtek_usage
               where user_id = auth.uid() and created_at >= public.lms_today_start()),
      'limit', s.bajtek_daily_limit),
    'prompt_grade', jsonb_build_object(
      'used', (select count(*) from public.lms_prompt_runs
               where user_id = auth.uid() and graded_at >= public.lms_today_start()),
      'limit', case when teacher then null else s.prompt_grade_daily_limit end),
    'llm', jsonb_build_object(
      'spent_usd', coalesce((select sum(cost_usd) from public.lms_llm_usage
                             where user_id = auth.uid() and created_at >= date_trunc('month', now())), 0),
      'limit_usd', coalesce(override, case when teacher then s.teacher_monthly_limit_usd else s.student_monthly_limit_usd end)));
end;
$$;

-- ---------------------------------------------------------------- grants

revoke execute on function public.lms_claim_prompt_grade(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.lms_claim_prompt_grade(uuid, uuid, int) to service_role;
revoke execute on function public.lms_my_ai_usage() from public, anon;
grant execute on function public.lms_my_ai_usage() to authenticated;

notify pgrst, 'reload schema';
