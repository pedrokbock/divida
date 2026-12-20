// Criação rápida na tela Hoje (proposta de 19/12/2026, ideia 1): escreve e
// confirma. Sem horário no texto, vence no fim do dia; "às 18h", "amanhã" e
// "sexta 9h" viram tarefa com horário. "Mais opções" abre o formulário completo.
// O microfone dita o texto (fase 8): o resultado entra no campo e você confirma.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { createTask, previewDueAt, quickAddInput } from '@/features/tasks';
import { useDictation } from '@/features/voice/use-dictation';
import { useTheme } from '@/hooks/use-theme';
import { utcOffset } from '@/lib/clock';

import { formatWhen } from './format';

export function QuickAdd({ now }: { now: number }) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dictation = useDictation((spoken) => {
    setText(spoken);
    setError(null);
  });

  const input = text.trim() ? quickAddInput(text, now, utcOffset(now)) : null;
  const preview = input
    ? previewDueAt(
        input.kind === 'timed' ? { kind: 'timed', dueAt: input.dueAt } : { kind: 'end_of_day' },
      )
    : null;

  async function submit() {
    if (!input || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await createTask(input);
      if (result.ok) setText('');
      else setError(result.error);
    } finally {
      setSaving(false);
    }
  }

  const helper = error
    ? error
    : dictation.listening
      ? dictation.partial || 'Ouvindo… fale a tarefa e o prazo ("pagar a luz amanhã às 10h").'
      : dictation.error
        ? dictation.error
        : preview === null
          ? 'Sem horário, vence às 23h59. Ex.: "ligar pro banco às 18h".'
          : preview.ok
            ? `${input?.title} · vence ${formatWhen(preview.value, now)}`
            : preview.error;
  const helperColor =
    error || (!dictation.listening && (dictation.error || (preview && !preview.ok)))
      ? theme.danger
      : dictation.listening
        ? theme.primary
        : theme.textSecondary;

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.row,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
      >
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setError(null);
          }}
          onSubmitEditing={submit}
          placeholder="O que você vai fazer?"
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="Nova tarefa rápida"
          returnKeyType="done"
          submitBehavior="submit"
          maxLength={200}
          style={[styles.input, { color: theme.text }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dictation.listening ? 'Parar de ouvir' : 'Ditar a tarefa'}
          onPress={() => (dictation.listening ? dictation.stop() : void dictation.start())}
          hitSlop={4}
          style={({ pressed }) => [
            styles.mic,
            {
              backgroundColor: dictation.listening ? theme.dangerSoft : 'transparent',
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <MicIcon color={dictation.listening ? theme.danger : theme.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Criar tarefa"
          accessibilityState={{ disabled: !input || saving }}
          disabled={!input || saving}
          onPress={submit}
          style={({ pressed }) => [
            styles.add,
            {
              backgroundColor: input ? theme.primary : theme.backgroundSelected,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text style={[styles.addText, { color: input ? theme.onPrimary : theme.textSecondary }]}>
            +
          </Text>
        </Pressable>
      </View>
      <View style={styles.footer}>
        <Text style={[styles.helper, { color: helperColor }]} numberOfLines={2}>
          {helper}
        </Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/tarefa/nova')} hitSlop={8}>
          <Text style={[styles.more, { color: theme.primary }]}>Mais opções</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Microfone desenhado com Views (sem pacote de ícones). */
function MicIcon({ color }: { color: string }) {
  return (
    <View style={styles.micIcon}>
      <View style={[styles.micHead, { borderColor: color }]} />
      <View style={[styles.micCup, { borderColor: color }]} />
      <View style={[styles.micStem, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    minHeight: 56,
  },
  input: { flex: 1, fontSize: 17, paddingVertical: Spacing.two },
  add: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mic: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.one,
  },
  micIcon: { width: 18, height: 22, alignItems: 'center' },
  micHead: { width: 9, height: 13, borderRadius: 5, borderWidth: 2 },
  micCup: {
    position: 'absolute',
    top: 6,
    width: 16,
    height: 11,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    borderWidth: 2,
    borderTopWidth: 0,
  },
  micStem: { width: 2, height: 5, marginTop: 3 },
  addText: { fontSize: 26, fontWeight: 600, lineHeight: 30 },
  footer: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  helper: { flex: 1, fontSize: 13, lineHeight: 18 },
  more: { fontSize: 13, fontWeight: 700 },
});
