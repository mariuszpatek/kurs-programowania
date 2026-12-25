// When the hints under a task unlock and what the page says while they are locked (used by hints.ts).
const FIRST_AFTER = 2;

type HintState = { total: number; kind: string; failed: number; passed: boolean; isTeacher: boolean };

// how many hints can be open now; a task handed in without a check (kind: local) never fails, so nothing is locked there
export function availableHints({ total, kind, failed, passed, isTeacher }: HintState): number {
  if (isTeacher || passed || kind === 'local') return total;
  return Math.min(total, Math.max(0, failed - FIRST_AFTER + 1));
}

export function lockedHintText(opened: number, failed: number): string {
  if (opened > 0) return 'Kolejna podpowiedź odblokuje się po następnym nieudanym sprawdzeniu.';
  const left = failed ? ` (zostało ${FIRST_AFTER - failed})` : '';
  return `Podpowiedź odblokuje się po ${FIRST_AFTER} nieudanych sprawdzeniach${left}. Najpierw spróbuj samodzielnie.`;
}
