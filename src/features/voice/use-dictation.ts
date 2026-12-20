// Ditado com o reconhecedor de fala do Android (expo-speech-recognition, spike 8).
// A tela fala só com este hook. O texto final vai pra `onFinal`; quem chama
// decide o que fazer (a criação rápida põe no campo pra você conferir).
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useState } from 'react';

import { dictationErrorMessage } from './errors';

export interface Dictation {
  listening: boolean;
  /** Texto parcial enquanto você fala. */
  partial: string;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

export function useDictation(onFinal: (text: string) => void): Dictation {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);

  useSpeechRecognitionEvent('result', (e) => {
    const text = e.results[0]?.transcript?.trim() ?? '';
    if (e.isFinal) {
      setPartial('');
      if (text) onFinal(text);
    } else {
      setPartial(text);
    }
  });
  useSpeechRecognitionEvent('error', (e) => setError(dictationErrorMessage(e.error)));
  // "end" sempre vem por último, até depois de erro.
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    setPartial('');
  });

  const start = useCallback(async () => {
    setError(null);
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setError(dictationErrorMessage('not-allowed'));
        return;
      }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setError(dictationErrorMessage('service-not-allowed'));
        return;
      }
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: 'pt-BR', interimResults: true, continuous: false });
    } catch (e) {
      console.warn('[voz] falha ao começar o ditado', e);
      setListening(false);
      setError(dictationErrorMessage('unknown'));
    }
  }, []);

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (e) {
      console.warn('[voz] falha ao parar o ditado', e);
    }
  }, []);

  return { listening, partial, error, start, stop };
}
