// Painel de criação no estilo Todoist (REDESENHO seção 6): um campo só, teclado aberto,
// chips com o padrão já marcado, trechos reconhecidos destacados e o painel continua
// aberto depois de enviar, pra próxima tarefa.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { DueAtPicker } from '@/components/due-at-picker';
import { capitalize, formatDay, formatWhen } from '@/components/format';
import { defaultTimedDueAt, minTimedDueAt } from '@/components/task-form';
import { Spacing } from '@/constants/theme';
import type { Priority, UtcOffsetMinutes } from '@/core/rules-engine';
import {
  createLabel,
  createTask,
  quickTimes,
  useLabels,
  useProjects,
  useSections,
} from '@/features/tasks';
import { parseQuickAdd, type QuickAddTokenType } from '@/features/tasks/quick-add-parser';
import { useDictation } from '@/features/voice/use-dictation';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { utcOffset } from '@/lib/clock';

import {
  buildQuickInput,
  dateInstant,
  EMPTY_CHIPS,
  highlightSegments,
  isoDayFrom,
  resolveQuick,
  type DateChoice,
  type QuickChips,
} from './to-input';

type PickerName = 'date' | 'deadline' | 'project' | 'section' | 'labels' | 'priority';

const PRIORITY_LABEL: Record<Priority, string> = { 1: 'P1', 2: 'P2', 3: 'P3', 4: 'P4' };

export function QuickCreatePanel() {
  const theme = useTheme();
  const now = useNow(15_000);
  const offset = utcOffset(now);
  const projects = useProjects();
  const allSections = useSections();
  const labels = useLabels();

  const [text, setText] = useState('');
  // Muda quando o texto é trocado de fora (voz, envio): o campo recomeça com o novo texto.
  const [fieldKey, setFieldKey] = useState(0);
  const [chips, setChips] = useState<QuickChips>(EMPTY_CHIPS);
  const [picker, setPicker] = useState<PickerName | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const dictation = useDictation((spoken) => {
    setText(spoken);
    setFieldKey((k) => k + 1);
    setError(null);
    setDone(null);
  });

  const catalog = useMemo(
    () => ({
      projects: projects.map((p) => ({ id: p.id, name: p.name })),
      sections: allSections.map((s) => ({ id: s.id, name: s.name, projectId: s.projectId })),
      labels: labels.map((l) => ({ id: l.id, name: l.name })),
    }),
    [projects, allSections, labels],
  );

  const parsed = useMemo(
    () =>
      parseQuickAdd(text, now, offset, {
        projects: catalog.projects.map((p) => p.name),
        sections: catalog.sections.map((s) => s.name),
        labels: catalog.labels.map((l) => l.name),
      }),
    [text, now, offset, catalog],
  );
  const resolved = useMemo(() => resolveQuick(parsed, chips, catalog), [parsed, chips, catalog]);
  const segments = useMemo(() => highlightSegments(text, parsed.tokens), [text, parsed.tokens]);

  const effectiveProjectId = resolved.projectId ?? 'inbox';
  const projectSections = catalog.sections.filter((s) => s.projectId === effectiveProjectId);
  const projectName = catalog.projects.find((p) => p.id === effectiveProjectId)?.name ?? 'Entrada';
  const sectionName = catalog.sections.find((s) => s.id === resolved.sectionId)?.name ?? null;
  const labelNames = [
    ...resolved.labelIds.map((id) => catalog.labels.find((l) => l.id === id)?.name ?? ''),
    ...resolved.missingLabels,
  ].filter(Boolean);

  const canSend = resolved.title.length > 0 && !saving;

  function patchChips(patch: Partial<QuickChips>) {
    setChips((c) => ({ ...c, ...patch }));
    setDone(null);
  }

  async function submit() {
    if (saving) return;
    if (!resolved.title) {
      setError('Escreva o que você vai fazer.');
      return;
    }
    setSaving(true);
    setError(null);
    setDone(null);
    try {
      // Etiqueta digitada que não existe: cria.
      const labelIds = [...resolved.labelIds];
      for (const name of resolved.missingLabels) {
        const created = await createLabel(name);
        if (!created.ok) {
          setError(created.error);
          return;
        }
        labelIds.push(created.value.id);
      }
      const input = buildQuickInput({ ...resolved, labelIds }, now, offset);
      const result = await createTask(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const due = result.value.dueAt;
      setDone(due === null ? 'Criada: sem data' : `Criada: vence ${formatWhen(due, now)}`);
      setText('');
      setFieldKey((k) => k + 1);
      // Projeto e seção ficam (várias tarefas seguidas no mesmo lugar); o resto volta ao padrão.
      setChips((c) => ({ ...EMPTY_CHIPS, projectId: c.projectId, sectionId: c.sectionId }));
      setPicker(null);
    } catch (e) {
      setError(`Não deu pra criar: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  }

  const tokenColor: Record<QuickAddTokenType, string> = {
    date: theme.primary,
    project: theme.warning,
    section: theme.warning,
    label: theme.success,
    priority: theme.danger,
    deadline: theme.danger,
  };

  const warnings: string[] = [];
  if (resolved.missingProject)
    warnings.push(`Projeto "${resolved.missingProject}" não existe: vai pra ${projectName}.`);
  if (resolved.missingSection)
    warnings.push(`Seção "${resolved.missingSection}" não existe em ${projectName}.`);
  if (resolved.missingLabels.length > 0)
    warnings.push(`Etiqueta nova será criada: ${resolved.missingLabels.join(', ')}.`);

  const dateLabel = describeDate(resolved.date, now, offset);

  function toggle(name: PickerName) {
    setPicker((p) => (p === name ? null : name));
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.root}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        style={styles.backdrop}
        onPress={() => router.back()}
      />
      <View style={[styles.sheet, { backgroundColor: theme.backgroundElement }]}>
        {done ? (
          <Text accessibilityLiveRegion="polite" style={[styles.done, { color: theme.success }]}>
            {done}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={[styles.done, { color: theme.danger }]}>
            {error}
          </Text>
        ) : null}

        <View style={styles.inputRow}>
          <TextInput
            key={fieldKey}
            autoFocus
            multiline={false}
            onChangeText={(t) => {
              setText(t);
              setError(null);
              setDone(null);
            }}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder="academia amanhã 18h #Saúde /Treino @rotina p1"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="Nova tarefa"
            maxLength={200}
            style={[styles.input, { color: theme.text }]}
          >
            {segments.map((seg, i) => (
              <Text
                key={i}
                style={seg.type ? { color: tokenColor[seg.type], fontWeight: '700' } : undefined}
              >
                {seg.text}
              </Text>
            ))}
          </TextInput>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dictation.listening ? 'Parar de ouvir' : 'Ditar a tarefa'}
            onPress={() => (dictation.listening ? dictation.stop() : void dictation.start())}
            hitSlop={4}
            style={[
              styles.iconButton,
              { backgroundColor: dictation.listening ? theme.dangerSoft : 'transparent' },
            ]}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: '700',
                color: dictation.listening ? theme.danger : theme.textSecondary,
              }}
            >
              {dictation.listening ? 'Parar' : 'Voz'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Criar tarefa"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={submit}
            style={[
              styles.iconButton,
              { backgroundColor: canSend ? theme.primary : theme.backgroundSelected },
            ]}
          >
            <Text
              style={{
                fontSize: 22,
                fontWeight: '700',
                color: canSend ? theme.onPrimary : theme.textSecondary,
              }}
            >
              +
            </Text>
          </Pressable>
        </View>

        {dictation.listening ? (
          <Text style={[styles.hint, { color: theme.primary }]}>
            {dictation.partial || 'Ouvindo… fale a tarefa e o prazo.'}
          </Text>
        ) : dictation.error ? (
          <Text style={[styles.hint, { color: theme.danger }]}>{dictation.error}</Text>
        ) : null}
        {warnings.map((w) => (
          <Text key={w} style={[styles.hint, { color: theme.warning }]}>
            {w}
          </Text>
        ))}

        {picker ? (
          <ScrollView style={styles.picker} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {picker === 'date' ? (
              <DatePicker
                value={chips.date}
                now={now}
                offset={offset}
                onPick={(date) => {
                  patchChips({ date });
                }}
              />
            ) : null}
            {picker === 'deadline' ? (
              <View style={styles.pickerBody}>
                <DueAtPicker
                  value={chips.deadline ?? defaultTimedDueAt(now)}
                  onChange={(deadline) => patchChips({ deadline })}
                  now={now}
                  minAt={minTimedDueAt(now)}
                />
                <TextButton
                  label="Sem prazo"
                  color={theme.danger}
                  onPress={() => {
                    patchChips({ deadline: null });
                    setPicker(null);
                  }}
                />
              </View>
            ) : null}
            {picker === 'project' ? (
              <View style={styles.pickerBody}>
                <ChoiceChips
                  accessibilityLabel="Projeto"
                  value={chips.projectId ?? 'inbox'}
                  onChange={(id) => {
                    patchChips({ projectId: id === 'inbox' ? null : id, sectionId: null });
                    setPicker(null);
                  }}
                  options={catalog.projects.map((p) => ({ value: p.id, label: p.name }))}
                />
              </View>
            ) : null}
            {picker === 'section' ? (
              <View style={styles.pickerBody}>
                {projectSections.length === 0 ? (
                  <Text style={{ color: theme.textSecondary }}>
                    {projectName} não tem seções ainda.
                  </Text>
                ) : (
                  <ChoiceChips
                    accessibilityLabel="Seção"
                    value={chips.sectionId ?? 'none'}
                    onChange={(id) => {
                      patchChips({ sectionId: id === 'none' ? null : id });
                      setPicker(null);
                    }}
                    options={[
                      { value: 'none', label: 'Sem seção' },
                      ...projectSections.map((s) => ({ value: s.id, label: s.name })),
                    ]}
                  />
                )}
              </View>
            ) : null}
            {picker === 'labels' ? (
              <View style={styles.pickerBody}>
                {catalog.labels.length === 0 ? (
                  <Text style={{ color: theme.textSecondary }}>
                    Sem etiquetas ainda. Escreva @nome no texto pra criar.
                  </Text>
                ) : (
                  <View style={styles.wrap}>
                    {catalog.labels.map((l) => {
                      const on = chips.labelIds.includes(l.id);
                      return (
                        <Chip
                          key={l.id}
                          label={`@${l.name}`}
                          active={on}
                          onPress={() =>
                            patchChips({
                              labelIds: on
                                ? chips.labelIds.filter((id) => id !== l.id)
                                : [...chips.labelIds, l.id],
                            })
                          }
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}
            {picker === 'priority' ? (
              <View style={styles.pickerBody}>
                <ChoiceChips
                  accessibilityLabel="Prioridade"
                  layout="segmented"
                  value={chips.priority ?? 4}
                  onChange={(p) => {
                    patchChips({ priority: p === 4 ? null : (p as Priority) });
                    setPicker(null);
                  }}
                  options={([1, 2, 3, 4] as Priority[]).map((p) => ({
                    value: p,
                    label: PRIORITY_LABEL[p],
                  }))}
                />
              </View>
            ) : null}
          </ScrollView>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chipRow}
        >
          <Chip
            label={dateLabel}
            active={picker === 'date' || resolved.dateFromText}
            onPress={() => toggle('date')}
          />
          <Chip
            label={
              resolved.deadline !== null ? `Prazo ${formatWhen(resolved.deadline, now)}` : 'Prazo'
            }
            active={picker === 'deadline' || resolved.deadline !== null}
            onPress={() => toggle('deadline')}
          />
          <Chip
            label={`# ${projectName}`}
            active={picker === 'project'}
            onPress={() => toggle('project')}
          />
          <Chip
            label={sectionName ? `/ ${sectionName}` : '/ Seção'}
            active={picker === 'section' || sectionName !== null}
            onPress={() => toggle('section')}
          />
          <Chip
            label={labelNames.length > 0 ? labelNames.map((n) => `@${n}`).join(' ') : '@ Etiquetas'}
            active={picker === 'labels' || labelNames.length > 0}
            onPress={() => toggle('labels')}
          />
          <Chip
            label={resolved.priority ? PRIORITY_LABEL[resolved.priority] : 'Prioridade'}
            active={picker === 'priority' || resolved.priority !== null}
            onPress={() => toggle('priority')}
          />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function describeDate(date: DateChoice | null, now: number, offset: UtcOffsetMinutes): string {
  if (date === null) return 'Hoje';
  if (date.kind === 'none') return 'Sem data';
  if (date.kind === 'timed') return capitalize(formatWhen(date.dueAt, now));
  const at = dateInstant(date, now, offset);
  return at === null ? 'Sem data' : capitalize(formatDay(at, now));
}

function DatePicker({
  value,
  now,
  offset,
  onPick,
}: {
  value: DateChoice | null;
  now: number;
  offset: UtcOffsetMinutes;
  onPick: (date: DateChoice | null) => void;
}) {
  const tomorrow = isoDayFrom(now, offset, 1);
  const shortcut =
    value === null
      ? 'today'
      : value.kind === 'none'
        ? 'none'
        : value.kind === 'end_of_day' && value.day === tomorrow
          ? 'tomorrow'
          : null;
  const times = quickTimes(now);
  const timed = value?.kind === 'timed' ? value.dueAt : null;

  return (
    <View style={styles.pickerBody}>
      <ChoiceChips
        accessibilityLabel="Data"
        layout="segmented"
        value={shortcut}
        onChange={(v) =>
          onPick(
            v === 'today'
              ? null
              : v === 'none'
                ? { kind: 'none' }
                : { kind: 'end_of_day', day: tomorrow },
          )
        }
        options={[
          { value: 'today', label: 'Hoje', description: '23h59' },
          { value: 'tomorrow', label: 'Amanhã', description: '23h59' },
          { value: 'none', label: 'Sem data', description: 'não cobra' },
        ]}
      />
      <ChoiceChips
        accessibilityLabel="Atalhos de horário"
        value={times.find((q) => q.at === timed)?.at ?? null}
        onChange={(dueAt) => onPick({ kind: 'timed', dueAt })}
        options={times.map((q) => ({ value: q.at, label: q.label }))}
      />
      <DueAtPicker
        value={timed ?? defaultTimedDueAt(now)}
        onChange={(dueAt) => onPick({ kind: 'timed', dueAt })}
        now={now}
        minAt={minTimedDueAt(now)}
      />
    </View>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? theme.backgroundSelected : 'transparent',
          borderColor: active ? theme.primary : theme.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.chipText, { color: active ? theme.text : theme.textSecondary }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function TextButton({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <Text style={{ color, fontWeight: '700', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
    gap: Spacing.two,
  },
  done: { fontSize: 14, fontWeight: '700', paddingHorizontal: Spacing.three },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    gap: Spacing.one,
  },
  input: { flex: 1, fontSize: 18, paddingVertical: Spacing.two },
  iconButton: {
    minWidth: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  hint: { fontSize: 13, lineHeight: 18, paddingHorizontal: Spacing.three },
  picker: { maxHeight: 320, paddingHorizontal: Spacing.three },
  pickerBody: { gap: Spacing.three, paddingBottom: Spacing.two },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chipRow: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  chip: {
    minHeight: 36,
    maxWidth: 240,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '600' },
});
