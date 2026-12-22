// The student's first name for the greeting. It lives in the auth account (user_metadata.lms_name), set on the
// account page; the prefix is there because the auth pool is shared with another app.

export const NAME_FIELD = 'lms_name';
const MAX_LENGTH = 40;

export function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').slice(0, MAX_LENGTH) : '';
}

export const greeting = (name: string) => (name ? `Cześć, ${name}!` : 'Cześć!');
