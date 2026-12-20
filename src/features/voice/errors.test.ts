import { dictationErrorMessage } from './errors';

describe('dictationErrorMessage', () => {
  it('não fala nada quando o ditado foi cancelado', () => {
    expect(dictationErrorMessage('aborted')).toBeNull();
  });

  it('explica silêncio, permissão e rede', () => {
    expect(dictationErrorMessage('no-speech')).toMatch(/Não ouvi/);
    expect(dictationErrorMessage('speech-timeout')).toMatch(/Não ouvi/);
    expect(dictationErrorMessage('not-allowed')).toMatch(/microfone/);
    expect(dictationErrorMessage('network')).toMatch(/internet/);
  });

  it('tem mensagem genérica pro resto', () => {
    expect(dictationErrorMessage('qualquer-coisa')).toMatch(/digite/);
  });
});
