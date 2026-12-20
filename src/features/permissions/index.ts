// Permissões pedidas na hora que precisam (PROJETO.md 3.10).
//
// CONTRATO de requirePermission / requireFeature (usado pelas telas de Bloqueio
// ANTES de ligar um recurso):
//
//   const ok = await requirePermission('accessibility', { feature: 'blockShortVideo' });
//   if (!ok) return; // não liga o recurso
//
//   const ok = await requireFeature('blockShortVideo'); // pede só as essenciais que faltam
//
// - Aceita uma permissão ou uma lista. Só o que FALTA entra no guia; o que já
//   está concedido (ou que o build nem tem, como acessibilidade na loja) é ignorado.
// - Nada falta: resolve `true` na hora, sem abrir tela.
// - Falta algo: abre /permissoes só com essas permissões (explicando pra quê e com
//   o passo a passo do aparelho) e resolve quando a pessoa termina:
//     true  = tudo que foi pedido está concedido (detectado sozinho ao voltar dos
//             ajustes do Android; a tela fecha sozinha em seguida);
//     false = fechou o guia, tocou em "Agora não", ou o módulo nativo não existe
//             neste build. A tela NÃO deve ligar o recurso.
// - Um pedido novo enquanto outro está aberto resolve o antigo com `false`.
// - Nunca rejeita. Não precisa de provider: pode ser chamada de qualquer handler.
import { router } from 'expo-router';
import type { PermissionKind } from 'focus-guard';

import { guardNative } from '@/features/guard/native';
import { PERMISSION_KEYS } from '@/hooks/use-guard-status';

import { essentialFor, toRequest, type Feature } from './requirements';

export type { Feature } from './requirements';

interface Pending {
  resolve: (granted: boolean) => void;
}

let pending: Pending | null = null;

/** Permissões que faltam agora, só entre as que este build usa. */
function currentMissing(): PermissionKind[] {
  const permissions = guardNative.getPermissionStatus();
  return PERMISSION_KEYS.filter((p) => !permissions[p.key]).map((p) => p.kind);
}

/**
 * Chamado pela tela /permissoes ao terminar (ou ser fechada). Resolve o pedido
 * em aberto; chamar sem pedido em aberto não faz nada.
 */
export function settlePermissionRequest(granted: boolean): void {
  const current = pending;
  pending = null;
  current?.resolve(granted);
}

export function requirePermission(
  kinds: PermissionKind | readonly PermissionKind[],
  options: { feature?: Feature } = {},
): Promise<boolean> {
  const wanted = typeof kinds === 'string' ? [kinds] : kinds;
  const request = toRequest(
    wanted,
    currentMissing(),
    PERMISSION_KEYS.map((p) => p.kind),
  );
  if (request.length === 0) return Promise.resolve(true);

  settlePermissionRequest(false);
  return new Promise<boolean>((resolve) => {
    pending = { resolve };
    router.push({
      pathname: '/permissoes',
      params: {
        kinds: request.join(','),
        ...(options.feature ? { feature: options.feature } : {}),
      },
    });
  });
}

/** Pede só as permissões essenciais do recurso que falta ligar. */
export function requireFeature(feature: Feature): Promise<boolean> {
  return requirePermission(essentialFor([feature]), { feature });
}
