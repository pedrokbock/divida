// Lembra qual visão da aba Bloqueio estava aberta (Limites, Recursos, Dívida): a aba
// é desmontada ao trocar de aba, e a pessoa volta onde estava.
export type BlockView = 'limits' | 'features' | 'debt';

let current: BlockView = 'limits';

export function getBlockView(): BlockView {
  return current;
}

export function setBlockView(view: BlockView): void {
  current = view;
}
