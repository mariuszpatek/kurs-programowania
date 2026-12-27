// Texts on a course without programming (`language: none`). A component writes its usual text and, next to it, the
// other version: data-no-code="…" (the text) or data-no-code-placeholder="…" (a field's placeholder).
import { isCoding } from '../../supabase/functions/_shared/course-kind';

export { isCoding };

/** What the empty field of Bajtek suggests asking. */
export const lessonQuestionExample = (language?: string | null) =>
  isCoding(language) ? 'Np. Czym się różni elif od drugiego if?' : 'Np. Dlaczego AI podaje zmyślone liczby?';

export function useNoCodeTexts(root: ParentNode = document) {
  // answers in a quiz are sentences here, not lines of code (lesson-widgets.css)
  document.documentElement.classList.add('no-code');
  for (const e of root.querySelectorAll<HTMLElement>('[data-no-code]')) e.textContent = e.dataset.noCode!;
  for (const e of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-no-code-placeholder]')) e.placeholder = e.dataset.noCodePlaceholder!;
}
