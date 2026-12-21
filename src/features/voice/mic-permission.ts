// Permissão do microfone no ditado: texto do diálogo e a decisão de retomar ao
// voltar das configurações do Android. Funções puras (o hook faz a parte de tela).

export const MIC_DIALOG = {
  title: 'Liberar o microfone',
  message:
    'Pra ditar a tarefa o Dívida precisa do microfone. Toque em "Abrir permissão", ligue o Microfone e volte: eu começo a ouvir sozinho.',
  cancel: 'Agora não',
  open: 'Abrir permissão',
} as const;

/** Ao voltar pro app: só retoma a gravação se a pessoa tinha ido liberar e liberou. */
export function shouldResumeDictation(awaitingSettings: boolean, granted: boolean): boolean {
  return awaitingSettings && granted;
}
