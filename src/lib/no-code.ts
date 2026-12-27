// Texts on a course without programming (`language: none`). A component writes its usual text and, next to it, the
// other version: data-no-code="…" (the text) or data-no-code-placeholder="…" (a field's placeholder).
import { isCoding } from '../../supabase/functions/_shared/course-kind';

export { isCoding };

/** What the empty field of Bajtek suggests asking. */
export const lessonQuestionExample = (language?: string | null) =>
  isCoding(language) ? 'Np. Czym się różni elif od drugiego if?' : 'Np. Dlaczego AI podaje zmyślone liczby?';

/** The platform's name, in the header and in the browser tab. */
export const SITE_NAME = 'Kurs programowania';

/** The name to show for these courses: a course without programming goes under its own title. */
export function siteName(courses: { title: string; language?: string | null }[]): string {
  if (!courses.length || courses.some((c) => isCoding(c.language))) return SITE_NAME;
  return courses.length === 1 ? courses[0].title : 'Kursy';
}

export function showSiteName(name: string) {
  const logo = document.querySelector('.logo');
  logo?.setAttribute('aria-label', name);
  const text = logo?.querySelector('.logo-text');
  if (text) text.textContent = name;
}

export function useNoCodeTexts(root: ParentNode = document) {
  // answers in a quiz are sentences here, not lines of code (lesson-widgets.css)
  document.documentElement.classList.add('no-code');
  for (const e of root.querySelectorAll<HTMLElement>('[data-no-code]')) e.textContent = e.dataset.noCode!;
  for (const e of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-no-code-placeholder]')) e.placeholder = e.dataset.noCodePlaceholder!;
}
