// Textos do relatório. Funções puras.

const MINUTE_MS = 60 * 1000;

/** "0 min", "menos de 1 min", "45 min", "2 h", "2 h 15 min", "3 d 4 h". */
export function formatDuration(ms: number): string {
  if (ms <= 0) return '0 min';
  if (ms < MINUTE_MS) return 'menos de 1 min';
  const totalMinutes = Math.round(ms / MINUTE_MS);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${minutes} min`;
}

/** Diferença com sinal: "+3", "−2", "igual". */
export function formatCountDiff(diff: number): string {
  if (diff === 0) return 'igual';
  return diff > 0 ? `+${diff}` : `−${Math.abs(diff)}`;
}

/** Diferença de tempo com sinal: "+15 min", "−1 h 5 min", "igual". */
export function formatDurationDiff(diff: number): string {
  if (Math.abs(diff) < MINUTE_MS) return 'igual';
  return `${diff > 0 ? '+' : '−'}${formatDuration(Math.abs(diff))}`;
}
