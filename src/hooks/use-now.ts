import { useEffect, useState } from 'react';

import { now } from '@/lib/clock';

/**
 * Instante atual que se atualiza sozinho a cada `intervalMs`.
 * Serve pros textos que dependem do relógio ("trava em 34 min", "vence hoje").
 */
export function useNow(intervalMs = 30_000): number {
  const [value, setValue] = useState(now);

  useEffect(() => {
    const timer = setInterval(() => setValue(now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return value;
}
