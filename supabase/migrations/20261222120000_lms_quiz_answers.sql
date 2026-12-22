-- Safe to run again (if not exists / drop if exists / or replace).
-- 1. Answers to the questions inside lessons (src/lib/quiz-answers.ts).
-- 2. Students read their own visits, for "Kontynuuj" on the home page.
-- 3. The dashboard gets every attempt: the function stopped at the newest 10000.
-- The site works without this migration too, just without remembered answers and with a rougher "Kontynuuj".

-- ---------------------------------------------------------------- answers in lessons

-- one row per question; quiz_key is a hash of its text and answers, picks are in the order they were clicked:
-- [{"index": 0, "answer": "9", "correct": false}, {"index": 1, "answer": "27", "correct": true}]
create table if not exists public.lms_quiz_answers (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  course_id uuid not null references public.lms_courses on delete cascade,
  lesson_number int not null,
  quiz_key text not null check (length(quiz_key) <= 32),
  question text not null default '' check (length(question) <= 300),
  picks jsonb not null check (jsonb_typeof(picks) = 'array' and length(picks::text) <= 10000),
  created_at timestamptz not null default now(),
  primary key (user_id, course_id, lesson_number, quiz_key)
);

alter table public.lms_quiz_answers enable row level security;

drop policy if exists "students read own quiz answers" on public.lms_quiz_answers;
create policy "students read own quiz answers" on public.lms_quiz_answers
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "students save own quiz answers" on public.lms_quiz_answers;
create policy "students save own quiz answers" on public.lms_quiz_answers
  for insert to authenticated
  with check (user_id = auth.uid() and public.lms_can_see_lesson(course_id, lesson_number));

drop policy if exists "students add to own quiz answers" on public.lms_quiz_answers;
create policy "students add to own quiz answers" on public.lms_quiz_answers
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.lms_can_see_lesson(course_id, lesson_number));

create or replace function public.lms_teacher_quiz_answers()
returns table (email text, course_id uuid, lesson_number int, question text, picks jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.lms_is_teacher() then
    raise exception 'teachers only';
  end if;
  return query
    select lower(u.email)::text, q.course_id, q.lesson_number, q.question, q.picks
    from public.lms_quiz_answers q join auth.users u on u.id = q.user_id
    order by q.created_at, q.user_id, q.quiz_key;
end;
$$;

revoke execute on function public.lms_teacher_quiz_answers() from anon, public;
grant execute on function public.lms_teacher_quiz_answers() to authenticated;

-- ---------------------------------------------------------------- own visits

drop policy if exists "students read own visits" on public.lms_visits;
create policy "students read own visits" on public.lms_visits
  for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- the dashboard reads page by page (src/lib/paging.ts)

-- The id settles the order of rows saved at the same moment, so no row falls between two pages.
create or replace function public.lms_teacher_attempts()
returns table (email text, task_id uuid, code text, passed boolean, results jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.lms_is_teacher() then
    raise exception 'teachers only';
  end if;
  return query
    select lower(u.email)::text, a.task_id, a.code, a.passed, a.results, a.created_at
    from public.lms_attempts a join auth.users u on u.id = a.user_id
    order by a.created_at desc, a.id desc;
end;
$$;

create or replace function public.lms_teacher_visits()
returns table (email text, course_id uuid, lesson_number int, task_id uuid, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.lms_is_teacher() then
    raise exception 'teachers only';
  end if;
  return query
    select lower(u.email)::text, v.course_id, v.lesson_number, v.task_id, v.created_at
    from public.lms_visits v join auth.users u on u.id = v.user_id
    order by v.created_at desc, v.id desc;
end;
$$;

notify pgrst, 'reload schema';
