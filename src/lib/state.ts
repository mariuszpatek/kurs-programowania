// Shared state of the task page: the AI assistant reads it to see the student's code and latest result.
export const taskState = {
  code: '',
  lastResult: '',
  /** How many hints are unlocked (hints.ts), so the tutor does not send the student to a locked one. */
  hintsAvailable: undefined as number | undefined,
};
