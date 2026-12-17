import type { DeviceInfo } from 'focus-guard';

type Result = { ok: true; info: DeviceInfo } | { ok: false; error: string };

/** Chama o Kotlin; nunca derruba a tela se o módulo não existir (web, Expo Go). */
export function getDeviceInfoSafe(): Result {
  try {
    // require tardio: requireNativeModule lança erro onde o módulo não foi compilado.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const FocusGuard = require('focus-guard').default;
    return { ok: true, info: FocusGuard.getDeviceInfo() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
