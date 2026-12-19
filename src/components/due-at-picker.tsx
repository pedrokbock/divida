import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ChoiceChips } from './choice-chips';
import { endOfLocalDay, nextSlot, startOfLocalDay } from './format';

const DAYS_AHEAD = 30;
const MINUTE_STEPS = [0, 15, 30, 45];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

type DueAtPickerProps = {
  /** Prazo escolhido, em epoch ms. */
  value: number;
  onChange: (value: number) => void;
  /** `datetime`: dia, hora e minuto. `date`: só o dia (vence às 23h59). */
  mode?: 'datetime' | 'date';
  now: number;
  /** Horários antes disto ficam desabilitados (ex.: agora + 1h de rascunho). */
  minAt?: number;
};

function withTime(dayStart: number, hour: number, minute: number): number {
  const d = new Date(dayStart);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/**
 * Seletor de prazo feito só com botões (sem dependência nativa nova):
 * uma fila de dias que rola para o lado, e grades de hora e minuto.
 */
export function DueAtPicker({ value, onChange, mode = 'datetime', now, minAt }: DueAtPickerProps) {
  const theme = useTheme();
  const selectedDay = startOfLocalDay(value);
  const selected = new Date(value);
  const hour = selected.getHours();
  const minute = selected.getMinutes();
  const min = minAt ?? -Infinity;

  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => startOfLocalDay(now, i));

  function pick(dayStart: number, h: number, m: number) {
    if (mode === 'date') {
      onChange(endOfLocalDay(dayStart));
      return;
    }
    const at = withTime(dayStart, h, m);
    // Se o horário ficou antes do mínimo (ex.: trocou pra hoje), pula pro primeiro válido.
    onChange(at < min ? nextSlot(min) : at);
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: theme.text }]}>Dia</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.days}
      >
        {days.map((dayStart, i) => {
          const isSelected = dayStart === selectedDay;
          const disabled =
            mode === 'date' ? endOfLocalDay(dayStart) < min : withTime(dayStart, 23, 45) < min;
          const top =
            i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : format(dayStart, 'EEE', { locale: ptBR });
          const bottom = format(dayStart, 'd/MM');
          return (
            <Pressable
              key={dayStart}
              accessibilityRole="radio"
              accessibilityLabel={format(dayStart, "EEEE, d 'de' MMMM", { locale: ptBR })}
              accessibilityState={{ selected: isSelected, disabled }}
              disabled={disabled}
              onPress={() => pick(dayStart, hour, minute)}
              style={({ pressed }) => [
                styles.day,
                {
                  backgroundColor: isSelected ? theme.primary : theme.backgroundElement,
                  borderColor: isSelected ? theme.primary : theme.border,
                  opacity: disabled ? 0.35 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.dayTop, { color: isSelected ? theme.onPrimary : theme.text }]}>
                {top}
              </Text>
              <Text
                style={[
                  styles.dayBottom,
                  { color: isSelected ? theme.onPrimary : theme.textSecondary },
                ]}
              >
                {bottom}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {mode === 'datetime' ? (
        <>
          <Text style={[styles.label, { color: theme.text }]}>Hora</Text>
          <ChoiceChips
            accessibilityLabel="Hora"
            value={hour}
            onChange={(h) => pick(selectedDay, h, minute)}
            options={HOURS.map((h) => ({
              value: h,
              label: `${h}h`,
              disabled: withTime(selectedDay, h, 45) < min,
            }))}
          />
          <Text style={[styles.label, { color: theme.text }]}>Minuto</Text>
          <ChoiceChips
            accessibilityLabel="Minuto"
            layout="segmented"
            value={MINUTE_STEPS.includes(minute) ? minute : null}
            onChange={(m) => pick(selectedDay, hour, m)}
            options={MINUTE_STEPS.map((m) => ({
              value: m,
              label: `:${String(m).padStart(2, '0')}`,
              disabled: withTime(selectedDay, hour, m) < min,
            }))}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  label: { fontSize: 14, fontWeight: 700, marginTop: Spacing.one },
  days: { gap: Spacing.two, paddingVertical: Spacing.half },
  day: {
    width: 64,
    paddingVertical: Spacing.two,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  dayTop: { fontSize: 14, fontWeight: 700, textTransform: 'capitalize' },
  dayBottom: { fontSize: 12 },
});
