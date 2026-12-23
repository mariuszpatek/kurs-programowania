// Validates course content and uploads it to Supabase.
//
//   npm run sync-content                       all courses in the content root
//   npm run sync-content -- python-podstawy    one course (folder name or path)
//   npm run sync-content -- --dry-run          validate only
//
// Course content is private: it lives outside this public repo and reaches students only through
// Supabase, which serves each student the lessons unlocked for them (RLS). A new lesson arrives as a draft
// that only the teacher sees; the teacher publishes it with the button in the dashboard. Syncing never
// changes whether an existing lesson is published. Reference solutions are used for validation and never uploaded.
//
// Needs PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { Marked } from 'marked';
import { contentRoot, courseDirs, loadCourse } from './content.mjs';
import { choiceChecks, clickTextProblems, consentProblems, nextWordProblems, noCodeProblems, promptBlockProblems, promptTaskProblems } from './course-checks.mjs';

/** Per-language validator scripts: read { tasks, lessons } as JSON on stdin, exit 1 on problems. */
const VALIDATORS = {
  python: 'validate_python.py',
};

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const target = args.find((a) => !a.startsWith('--'));
const root = contentRoot();
const path = target ? (existsSync(target) ? resolve(target) : join(root, target)) : root;
const dirs = courseDirs(path);
if (!dirs.length) {
  console.error(`No course (course.yaml) found in ${path}`);
  process.exit(1);
}

function validate(language, tasks, lessons) {
  const script = VALIDATORS[language];
  if (!script) {
    console.warn(`  ! brak walidatora dla języka „${language}”, testy nie zostały sprawdzone`);
    return true;
  }
  const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'py' : 'python3');
  const result = spawnSync(python, [join(import.meta.dirname, script)], { input: JSON.stringify({ tasks, lessons }), encoding: 'utf-8' });
  if (result.stdout.trim()) console.log(result.stdout.trimEnd().replace(/^/gm, '  '));
  process.stderr.write(result.stderr);
  return result.status === 0;
}

/** Every "## @slug" note needs its <!-- nauczyciel: slug --> marker in the lesson and the other way round (src/lib/teacher-notes.ts). */
function checkNoteMarkers(lessons, teacherNotes) {
  let ok = true;
  for (const lesson of lessons) {
    const notes = teacherNotes.find((n) => n.lesson_number === lesson.number)?.body_md ?? '';
    const noteSlugs = [...notes.replace(/^\s*```[\s\S]*?^\s*```/gm, '').matchAll(/^## @([\w-]+)/gm)].map((m) => m[1]);
    const markers = [...lesson.body_md.matchAll(/<!--\s*nauczyciel:\s*([\w-]+)\s*-->/g)].map((m) => m[1]);
    const fail = (message) => {
      console.error(`  ✗ lekcja ${lesson.number}: ${message}`);
      ok = false;
    };
    for (const slug of noteSlugs.filter((s, i) => noteSlugs.indexOf(s) !== i)) fail(`notatka @${slug} jest dwa razy w .teacher.md`);
    for (const slug of markers.filter((s, i) => markers.indexOf(s) !== i)) fail(`znacznik „nauczyciel: ${slug}” jest dwa razy w lekcji`);
    for (const slug of noteSlugs.filter((s) => !markers.includes(s))) fail(`notatka @${slug} nie ma znacznika <!-- nauczyciel: ${slug} --> w lekcji`);
    for (const slug of markers.filter((s) => !noteSlugs.includes(s))) fail(`znacznik „nauczyciel: ${slug}” nie ma notatki „## @${slug}” w .teacher.md`);
  }
  return ok;
}

/** Every <!-- zadanie: N --> in a lesson must point at a task of that lesson (src/lib/task-checks.ts). */
function checkTaskMarkers(lessons, tasks) {
  let ok = true;
  for (const lesson of lessons) {
    const numbers = tasks.filter((t) => t.lesson_number === lesson.number).map((t) => t.number);
    for (const [, list] of lesson.body_md.matchAll(/<!--\s*zadanie:\s*([^>]*?)\s*-->/g)) {
      if (!/^\d+(\s*,\s*\d+)*$/.test(list)) {
        console.error(`  ✗ lekcja ${lesson.number}: znacznik „zadanie: ${list}” powinien mieć numery zadań, np. <!-- zadanie: 3 --> albo <!-- zadanie: 3, 4 -->`);
        ok = false;
        continue;
      }
      for (const n of list.split(',').map((x) => Number(x.trim())).filter((n) => !numbers.includes(n))) {
        console.error(`  ✗ lekcja ${lesson.number}: znacznik „zadanie: ${n}”, a lekcja nie ma zadania numer ${n}`);
        ok = false;
      }
    }
  }
  return ok;
}

/** A checkbox list is a quiz (src/lib/quiz.ts): exactly one [x] and an explanation under every answer. */
function checkQuizzes(docs) {
  let ok = true;
  for (const { where, body_md } of docs) {
    const fail = (message) => {
      console.error(`  ✗ ${where}: ${message}`);
      ok = false;
    };
    const lexer = new Marked();
    lexer.walkTokens(lexer.lexer(body_md), (token) => {
      if (token.type !== 'list' || !token.items.some((item) => item.task)) return;
      const first = token.items[0].text.split('\n')[0];
      if (!token.items.every((item) => item.task)) return fail(`quiz „${first}…”: każdy punkt listy potrzebuje [ ] albo [x]`);
      if (token.items.length < 2) return fail(`quiz „${first}”: potrzeba co najmniej dwóch odpowiedzi`);
      const right = token.items.filter((item) => item.checked).length;
      if (right !== 1) fail(`quiz „${first}…”: dokładnie jedna odpowiedź ma mieć [x], a ma ${right}`);
      for (const item of token.items) {
        const [answer, ...explanation] = item.text.split('\n');
        if (!explanation.join('').trim()) fail(`quiz, odpowiedź „${answer}”: brak wyjaśnienia we wciętej linijce pod nią`);
      }
    });
  }
  return ok;
}

/** Prints problems found by course-checks.mjs; true when there are none. */
function report(problems) {
  for (const problem of problems) console.error(`  ✗ ${problem}`);
  return !problems.length;
}

/** Adds choice_checks to every "choice" task: what the validator has to run and compare. */
function prepareChoiceTasks(tasks, coding) {
  return report(
    tasks.filter((t) => t.kind === 'choice').flatMap((task) => {
      const { problems, checks } = choiceChecks(task.body_md, coding);
      task.choice_checks = checks;
      return problems.map((problem) => `zadanie ${task.slug}: ${problem}`);
    }),
  );
}

/** An "explain" task needs the teacher's key: the friend asks by it and the summary grades by it. */
function checkExplainTasks(tasks) {
  const missing = tasks.filter((t) => t.kind === 'explain' && !t.teacher_notes);
  for (const t of missing) console.error(`  ✗ zadanie ${t.slug}: kind: explain potrzebuje klucza w pliku .teacher.md`);
  return !missing.length;
}

let courses;
try {
  courses = dirs.map(loadCourse);
} catch (err) {
  // a broken file: say which one and why, without a stack trace
  console.error(`✗ ${err.message}\nWalidacja nie przeszła, nic nie zostało wgrane.`);
  process.exit(1);
}
let ok = true;
for (const { course, lessons, tasks, teacherNotes, unusedDrawings } of courses) {
  console.log(`${course.title} (${course.slug}): ${lessons.length} lekcji, ${tasks.length} zadań`);
  if (unusedDrawings.length) console.warn(`  ! rysunki, których nie ma w żadnej lekcji: ${unusedDrawings.join(', ')}`);
  // language: none is a course without programming: nothing to run, so no validator script
  const coding = course.language !== 'none';
  ok = prepareChoiceTasks(tasks, coding) && ok;
  ok = checkExplainTasks(tasks) && ok;
  ok = report(promptTaskProblems(tasks)) && ok;
  ok = (coding ? validate(course.language, tasks, lessons) : report(noCodeProblems(tasks, lessons))) && ok;
  ok = checkNoteMarkers(lessons, teacherNotes) && ok;
  ok = checkTaskMarkers(lessons, tasks) && ok;
  const docs = [
    ...lessons.map((l) => ({ where: `lekcja ${l.number}`, body_md: l.body_md })),
    ...tasks.map((t) => ({ where: `zadanie ${t.slug}`, body_md: t.body_md })),
  ];
  ok = checkQuizzes(docs) && ok;
  ok = report(docs.flatMap((d) => [...nextWordProblems(d.body_md), ...promptBlockProblems(d.body_md), ...clickTextProblems(d.body_md), ...consentProblems(d.body_md)].map((problem) => `${d.where}: ${problem}`))) && ok;
  if (!coding && ok) console.log('  OK: kurs bez programowania, sprawdzone pytania, przykłady i rodzaje zadań');
}
if (!ok) {
  console.error('Walidacja nie przeszła, nic nie zostało wgrane.');
  process.exit(1);
}
if (dryRun) process.exit(0);

const url = process.env.SUPABASE_URL ?? process.env.PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Missing PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}
const db = createClient(url, serviceKey, { auth: { persistSession: false } });
const check = (what, { error }) => {
  if (error) {
    console.error(`${what}: ${error.message}`);
    process.exit(1);
  }
};

for (const { course, lessons, tasks, teacherNotes } of courses) {
  const saved = await db
    .from('lms_courses')
    .upsert(
      {
        slug: course.slug,
        title: course.title,
        language: course.language,
        level: course.level ?? '',
        description: course.description ?? '',
        tutor_prompt: course.tutor_prompt,
        // needs the lms_course_assistant_notes migration
        assistant_notes: course.assistant_notes,
        // order in the learning path; needs the lms_llm migration (column lms_courses.position)
        ...(course.position !== undefined ? { position: course.position } : {}),
      },
      { onConflict: 'slug' },
    )
    .select('id')
    .single();
  check('course', saved);
  const courseId = saved.data.id;

  // Keep the published/draft state the teacher set in the dashboard; new lessons start as drafts
  // and new tasks take the state of their lesson.
  // A failed read must stop the sync: treating every lesson as new would turn the whole course into drafts.
  const [lessonsRead, tasksRead] = await Promise.all([
    db.from('lms_lessons').select('number, draft').eq('course_id', courseId),
    db.from('lms_tasks').select('slug, draft').eq('course_id', courseId),
  ]);
  check('remote lessons', lessonsRead);
  check('remote tasks', tasksRead);
  const { data: remoteLessons } = lessonsRead;
  const { data: remoteTasks } = tasksRead;
  const lessonDraft = new Map((remoteLessons ?? []).map((l) => [l.number, l.draft]));
  const taskDraft = new Map((remoteTasks ?? []).map((t) => [t.slug, t.draft]));
  const lessonRows = lessons.map((l) => ({ ...l, course_id: courseId, draft: lessonDraft.get(l.number) ?? true }));
  const taskRows = tasks.map(({ solution, bad, teacher_notes, choice_checks, start_as_draft, ...t }) => ({
    ...t,
    course_id: courseId,
    draft: taskDraft.get(t.slug) ?? (start_as_draft || (lessonDraft.get(t.lesson_number) ?? true)),
  }));
  const newDrafts = lessonRows.filter((l) => !lessonDraft.has(l.number)).map((l) => l.number);
  if (lessonRows.length) check('lessons', await db.from('lms_lessons').upsert(lessonRows, { onConflict: 'course_id,number' }));
  if (taskRows.length) check('tasks', await db.from('lms_tasks').upsert(taskRows, { onConflict: 'course_id,slug' }));

  // Teacher notes live in their own table that only teachers can read (RLS).
  const noteRows = teacherNotes.map((n) => ({ ...n, course_id: courseId }));
  if (noteRows.length) check('teacher notes', await db.from('lms_teacher_notes').upsert(noteRows, { onConflict: 'course_id,lesson_number' }));
  const withNotes = noteRows.map((n) => n.lesson_number);
  check(
    'teacher notes cleanup',
    await db
      .from('lms_teacher_notes')
      .delete()
      .eq('course_id', courseId)
      .not('lesson_number', 'in', `(${withNotes.length ? withNotes.join(',') : -1})`),
  );

  // Task notes (solution and explanation) also live in a table that only teachers can read.
  const taskNoteRows = tasks.filter((t) => t.teacher_notes).map((t) => ({ course_id: courseId, slug: t.slug, body_md: t.teacher_notes }));
  if (taskNoteRows.length) check('task notes', await db.from('lms_task_notes').upsert(taskNoteRows, { onConflict: 'course_id,slug' }));
  check(
    'task notes cleanup',
    await db
      .from('lms_task_notes')
      .delete()
      .eq('course_id', courseId)
      .not('slug', 'in', `(${taskNoteRows.map((n) => `"${n.slug}"`).join(',') || '""'})`),
  );

  // Tasks removed from the folder are reported, not deleted: deleting would also delete students' attempts.
  const { data: remote } = await db.from('lms_tasks').select('slug').eq('course_id', courseId);
  const orphans = (remote ?? []).map((r) => r.slug).filter((s) => !taskRows.some((t) => t.slug === s));
  if (orphans.length) console.warn(`  ! w bazie są zadania, których nie ma w folderze (zostawione): ${orphans.join(', ')}`);
  console.log(`  wgrano: ${course.slug}${noteRows.length ? `, notatki nauczyciela do lekcji: ${withNotes.join(', ')}` : ''}`);
  const withoutNotes = tasks.filter((t) => !t.teacher_notes).map((t) => t.slug);
  console.log(`  notatki do zadań: ${taskNoteRows.length}/${tasks.length}${withoutNotes.length ? ` (bez: ${withoutNotes.join(', ')})` : ''}`);
  const drafts = lessonRows.filter((l) => l.draft).map((l) => l.number);
  if (drafts.length) console.log(`  szkice (widzi je tylko nauczyciel, publikacja w panelu): lekcja ${drafts.join(', ')}`);
  if (newDrafts.length) console.log(`  nowe lekcje: ${newDrafts.join(', ')}`);
}
