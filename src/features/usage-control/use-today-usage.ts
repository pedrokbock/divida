// Uso de hoje por app (tempo na frente), lido do Android a cada 30 s enquanto a tela
// está em foco. Serve pra mostrar "usado hoje" e o restante de cada limite; quem
// bloqueia de verdade é o Kotlin. null = sem "Acesso ao uso", erro ou build antigo
// (nunca vira zero: a tela diz que não dá pra medir).
import { useFocusEffect } from 'expo-router';
import { startOfDay } from 'date-fns';
import { useCallback, useEffect, useState } from 'react';

import { guardNative } from '@/features/guard/native';
import { now } from '@/lib/clock';

import type { UsageToday } from './block-state';

const REFRESH_MS = 30_000;

/** Lê o uso do dia agora. Função à parte pra testar e reaproveitar. */
export function readUsageToday(at: number = now()): UsageToday {
  if (!guardNative.hasDailyUsage()) return null;
  const daily = guardNative.getDailyUsage(startOfDay(at).getTime(), at, false);
  if (daily === null) return null;
  return new Map(daily.apps.map((a) => [a.package, a.foregroundMs] as const));
}

export function useTodayUsage(): UsageToday {
  const [usage, setUsage] = useState<UsageToday>(null);
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setUsage(readUsageToday());
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    if (!focused) return;
    const timer = setInterval(() => setUsage(readUsageToday()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [focused]);

  return usage;
}
