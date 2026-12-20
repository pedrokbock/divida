// Mensagens de erro do ditado, por código do expo-speech-recognition. Função pura.
// Erro nunca impede criar a tarefa: o campo de texto continua lá.

/** Texto pro usuário, ou null quando não precisa dizer nada (ex.: cancelou). */
export function dictationErrorMessage(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'no-speech':
    case 'speech-timeout':
      return 'Não ouvi nada. Toque no microfone e fale a tarefa.';
    case 'not-allowed':
      return 'Sem permissão do microfone. Libere em Configurações > Apps > Dívida > Permissões.';
    case 'network':
      return 'Sem internet pro reconhecimento de voz. Digite a tarefa.';
    case 'language-not-supported':
      return 'O reconhecimento de voz do celular não tem português do Brasil. Digite a tarefa.';
    case 'service-not-allowed':
      return 'Reconhecimento de voz indisponível. Confira se o "Reconhecimento e síntese de fala do Google" está ativo.';
    case 'busy':
    case 'too-many-requests':
      return 'O reconhecimento de voz está ocupado. Tente de novo em instantes.';
    default:
      return 'Não deu pra ouvir. Tente de novo ou digite a tarefa.';
  }
}
