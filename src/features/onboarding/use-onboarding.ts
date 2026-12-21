import { router } from 'expo-router';
import { useEffect } from 'react';

import { getSetting } from '@/data/settings-repo';

import { ONBOARDING_KEY, shouldShowOnboarding } from './logic';

/** No primeiro uso (sem a marca em `settings`), abre o onboarding por cima das abas. */
export function useOnboardingRedirect(): void {
  useEffect(() => {
    let cancelled = false;
    void getSetting(ONBOARDING_KEY).then((stored) => {
      if (cancelled || !shouldShowOnboarding(stored)) return;
      // Espera a navegação montar as abas antes de trocar de tela.
      setTimeout(() => router.replace('/onboarding'), 0);
    });
    return () => {
      cancelled = true;
    };
  }, []);
}
