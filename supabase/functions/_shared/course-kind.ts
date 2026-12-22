// Courses without programming ("AI w biznesie") have `language: none` in course.yaml. The site and the assistants
// ask here, so nobody on such a course reads about code or Python. No imports: the site uses this file too.

export const NO_CODE = 'none';

/** A missing language counts as programming, as in the database (default 'python'). */
export const isCoding = (language?: string | null): boolean => language !== NO_CODE;
