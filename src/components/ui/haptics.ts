// Feedback tátil. O módulo nativo (expo-haptics) só existe no dev build gerado DEPOIS de
// instalar o pacote: num build antigo o import falha. Por isso é carregado sob demanda e
// qualquer falha vira "sem vibração", nunca erro.

type HapticsModule = typeof import('expo-haptics');

let cached: Promise<HapticsModule | null> | null = null;

function load(): Promise<HapticsModule | null> {
  cached ??= import('expo-haptics').catch(() => null);
  return cached;
}

/** Toque leve (concluir, ligar chave). */
export function hapticLight(): void {
  load()
    .then((h) => h?.impactAsync(h.ImpactFeedbackStyle.Light))
    .catch(() => {});
}

/** Confirmação de sucesso (dívida zerada). */
export function hapticSuccess(): void {
  load()
    .then((h) => h?.notificationAsync(h.NotificationFeedbackType.Success))
    .catch(() => {});
}

/** Aviso (ação bloqueada). */
export function hapticWarning(): void {
  load()
    .then((h) => h?.notificationAsync(h.NotificationFeedbackType.Warning))
    .catch(() => {});
}
