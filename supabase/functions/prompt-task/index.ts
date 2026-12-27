// Tasks where the student writes a prompt (kind: prompt). { action: 'run' } sends it to the model through `llm`,
// so the model, the monthly limit and the usage are the same as for ask(); { action: 'grade' } grades a saved answer.
// Answers are kept in lms_prompt_runs and the teacher's criteria stay here: the browser sends only the prompt.
import Anthropic from 'npm:@anthropic-ai/sdk@1';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { forbiddenCount, parsePromptKey, programChecks, type PromptKey } from '../_shared/prompt-key.mjs';
import { CHAT_SYSTEM, GRADE_SCHEMA, MAX_PROMPT_CHARS, answersToGrade, gradeSystem, mergeGrade, passed } from './prompt.ts';

// Set in the dashboard ("Model AI", lms_llm_settings); used only without that row. The grader is the model that
// also sums up "Wytłumacz koledze".
const DEFAULTS = { explain_summary_model: 'claude-sonnet-5-5', prompt_grade_daily_limit: 30 };
// thinking counts toward it too, and an answer cut in half could not be graded fairly
const MAX_TOKENS = 4000;
const RUN_COLUMNS = 'id, prompt, reply, model, grade, passed, created_at';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const authorization = req.headers.get('Authorization') ?? '';
  const supabase = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: 'Zaloguj się, żeby wysłać polecenie.' }, 401);
  const { data: hasAccess } = await supabase.rpc('lms_has_access');
  if (!hasAccess) return json({ error: 'To konto nie ma dostępu do kursu. Napisz do nauczyciela.' }, 403);

  const body = await req.json().catch(() => null);
  // read with the student's key: RLS hides drafts and locked lessons
  const { data: task } = await supabase
    .from('lms_tasks')
    .select('id, kind, title, body_md, course_id, slug')
    .eq('id', String(body?.taskId ?? ''))
    .maybeSingle();
  if (!task || task.kind !== 'prompt') return json({ error: 'Nie ma takiego zadania. Odśwież stronę.' }, 404);

  const { data: note } = await admin.from('lms_task_notes').select('body_md').eq('course_id', task.course_id).eq('slug', task.slug).maybeSingle();
  let key: PromptKey;
  try {
    key = parsePromptKey(note?.body_md ?? '');
  } catch (e) {
    console.error('key', task.slug, e);
    return json({ error: 'To zadanie nie ma jeszcze kryteriów oceny. Napisz do nauczyciela.' }, 500);
  }

  if (body?.action === 'run') {
    const prompt = String(body?.prompt ?? '').trim();
    if (!prompt) return json({ error: 'Najpierw napisz polecenie.' }, 400);
    if (prompt.length > MAX_PROMPT_CHARS) return json({ error: `Polecenie jest za długie: najwyżej ${MAX_PROMPT_CHARS} znaków.` }, 400);
    const found = forbiddenCount(key, prompt);
    if (found) return json({ error: `Polecenie nie zostało wysłane: są w nim dane, których nie wolno wkleić (znalezione: ${found}). Usuń je i spróbuj jeszcze raz.` }, 400);
    const response = await fetch(`${url}/functions/v1/llm`, {
      method: 'POST',
      headers: { Authorization: authorization, apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ system: CHAT_SYSTEM, messages: [{ role: 'user', content: prompt }], max_tokens: MAX_TOKENS }),
    });
    const answer = await response.json().catch(() => null);
    if (!response.ok) return json({ error: answer?.error ?? 'Model jest chwilowo niedostępny. Spróbuj za chwilę.' }, response.status);
    if (!answer?.text?.trim() || answer.stop_reason === 'max_tokens') {
      return json({ error: 'Model nie dokończył odpowiedzi. Poproś o krótszą i wyślij jeszcze raz.' }, 502);
    }
    const { data: run, error } = await admin
      .from('lms_prompt_runs')
      .insert({ user_id: auth.user.id, task_id: task.id, prompt, reply: answer.text, model: answer.model })
      .select(RUN_COLUMNS)
      .single();
    if (error) {
      console.error('run not saved', error);
      return json({ error: 'Nie udało się zapisać odpowiedzi. Spróbuj jeszcze raz.' }, 500);
    }
    return json({ run });
  }

  if (body?.action !== 'grade') return json({ error: 'Odśwież stronę i spróbuj jeszcze raz.' }, 400);

  const readRun = () =>
    admin.from('lms_prompt_runs').select(RUN_COLUMNS).eq('id', String(body?.runId ?? '')).eq('user_id', auth.user!.id).eq('task_id', task.id).maybeSingle();
  const { data: run } = await readRun();
  if (!run) return json({ error: 'Nie ma takiej odpowiedzi. Odśwież stronę.' }, 404);
  if (run.grade) return json({ run });

  const [{ data: settings }, { data: isTeacher }] = await Promise.all([
    admin.from('lms_llm_settings').select(Object.keys(DEFAULTS).join(', ')).eq('id', 1).maybeSingle(),
    supabase.rpc('lms_is_teacher'),
  ]);
  const { explain_summary_model: model, prompt_grade_daily_limit: dailyLimit } = { ...DEFAULTS, ...(settings ?? {}) } as typeof DEFAULTS;

  const { data: claim, error: claimError } = await admin.rpc('lms_claim_prompt_grade', {
    p_run: run.id,
    p_user: auth.user.id,
    daily_limit: isTeacher ? null : dailyLimit,
  });
  if (claimError) return json({ error: 'Nie udało się sprawdzić limitu.' }, 500);
  if (claim === 'daily') return json({ error: `Na dziś wykorzystano limit ocen (${dailyLimit}). Odnowi się o północy. Polecenia możesz wysyłać dalej.` }, 429);
  if (claim !== 'ok') return json({ error: 'Ta odpowiedź jest właśnie oceniana. Odśwież stronę za chwilę.' }, 409);
  // a failed grading does not count toward the limit and can be tried again at once
  const release = () => admin.from('lms_prompt_runs').update({ graded_at: null }).eq('id', run.id).is('grade', null);

  try {
    const checks = programChecks(key, run.prompt, run.reply);
    const result = await anthropic.messages.create({
      model,
      max_tokens: 8000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: GRADE_SCHEMA } },
      system: gradeSystem(task, key, checks),
      messages: [{ role: 'user', content: answersToGrade(run.prompt, run.reply) }],
    });
    if (result.stop_reason !== 'end_turn') throw new Error(`grade stopped: ${result.stop_reason}`);
    const text = result.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const grade = mergeGrade(key, checks, JSON.parse(text));
    const ok = passed(grade);
    const saved = await admin.from('lms_prompt_runs').update({ grade, passed: ok }).eq('id', run.id);
    if (saved.error) throw new Error(`grade not saved: ${saved.error.message}`);
    const attempt = await admin.from('lms_attempts').insert({
      user_id: auth.user.id,
      task_id: task.id,
      code: run.prompt,
      passed: ok,
      results: { kind: 'prompt', reply: run.reply, model: run.model, grade },
    });
    if (attempt.error) console.error('attempt not saved', attempt.error);
    return json({ run: { ...run, grade, passed: ok } });
  } catch (e) {
    await release();
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Za dużo ocen naraz. Spróbuj za minutę.' }, 429);
    console.error('grade', e);
    return json({ error: 'Nie udało się ocenić odpowiedzi. Spróbuj jeszcze raz.' }, 502);
  }
});
