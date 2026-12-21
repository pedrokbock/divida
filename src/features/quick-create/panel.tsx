// Criação de tarefa (REDESENHO seção 6): folha inferior por cima da tela atual, teclado
// aberto, UM campo só, chips embaixo (projeto, data, prioridade, etiquetas, +), trechos
// reconhecidos destacados (com botão pra desligar cada um) e a folha continua aberta
// depois de enviar. Colar várias linhas cria uma tarefa por linha. "toda segunda 18h"
// vira rotina (features/routines). É a ÚNICA porta de criação do app.
//
// Rota: /criar. Parâmetros opcionais: projectId e sectionId (a folha nasce dentro do
// projeto/seção de onde foi aberta) e text (texto inicial).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { DueAtPicker } from '@/components/due-at-picker';
import { capitalize, formatDay, formatWhen } from '@/components/format';
import { defaultTimedDueAt, minTimedDueAt } from '@/components/task-form';
import { AppText, FilterChip, Icon, Sheet } from '@/components/ui';
import { Radius, Space, TypeScale } from '@/constants/theme';
import {
  describeWeekdays,
  DURATION_PRESETS,
  formatDuration,
  type Priority,
  type UtcOffsetMinutes,
} from '@/core/rules-engine';
import { saveRoutine } from '@/features/routines';
import { createLabel, createTask, useLabels, useProjects, useSections } from '@/features/tasks';
import { parseQuickAdd, type QuickAddTokenType } from '@/features/tasks/quick-add-parser';
import { useDictation } from '@/features/voice/use-dictation';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { utcOffset } from '@/lib/clock';

import { DateSheet } from './date-sheet';
import {
  buildQuickInput,
  buildRoutineDraft,
  dateInstant,
  EMPTY_CHIPS,
  highlightSegments,
  normName,
  resolveQuick,
  splitPastedLines,
  type DateChoice,
  type QuickChips,
  type QuickResolved,
} from './to-input';

type PickerName =
  'project' | 'priority' | 'labels' | 'more' | 'deadline' | 'section' | 'description' | 'duration';

const PRIORITY_LABEL: Record<Priority, string> = { 1: 'P1', 2: 'P2', 3: 'P3', 4: 'P4' };
const PRIORITY_TEXT: Record<Priority, string> = {
  1: 'Prioridade 1',
  2: 'Prioridade 2',
  3: 'Prioridade 3',
  4: 'Prioridade 4',
};
const CLOSE_DELAY_MS = 240;

function closeScreen() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function QuickCreatePanel() {
  const params = useLocalSearchParams<{ projectId?: string; sectionId?: string; text?: string }>();
  const theme = useTheme();
  const now = useNow(15_000);
  const offset = utcOffset(now);
  const projects = useProjects();
  const allSections = useSections();
  const labels = useLabels();

  const [visible, setVisible] = useState(true);
  const [text, setText] = useState(params.text ?? '');
  // Muda quando o texto é trocado de fora (voz, envio): o campo recomeça com o novo texto.
  const [fieldKey, setFieldKey] = useState(0);
  const [chips, setChips] = useState<QuickChips>(() => ({
    ...EMPTY_CHIPS,
    projectId: params.projectId && params.projectId !== 'inbox' ? params.projectId : null,
    sectionId: params.sectionId ? params.sectionId : null,
  }));
  const [ignored, setIgnored] = useState<string[]>([]);
  const [picker, setPicker] = useState<PickerName | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Etiquetas criadas nesta sessão (a lista reativa pode demorar um instante a chegar).
  const createdLabels = useRef<Record<string, string>>({});

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  function close() {
    setVisible(false);
    closeTimer.current = setTimeout(closeScreen, CLOSE_DELAY_MS);
  }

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
  const known = useMemo(
    () => ({
      projects: catalog.projects.map((p) => p.name),
      sections: catalog.sections.map((s) => s.name),
      labels: catalog.labels.map((l) => l.name),
    }),
    [catalog],
  );

  // Só vale desligar o que ainda está no texto.
  const activeIgnored = useMemo(
    () => ignored.filter((i) => text.toLowerCase().includes(i.toLowerCase())),
    [ignored, text],
  );
  const parsed = useMemo(
    () => parseQuickAdd(text, now, offset, known, activeIgnored),
    [text, now, offset, known, activeIgnored],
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

  /** Cria as etiquetas digitadas que não existem e devolve os ids finais. */
  async function labelIdsFor(r: QuickResolved): Promise<string[] | string> {
    const ids = [...r.labelIds];
    for (const name of r.missingLabels) {
      const key = normName(name);
      const cached = createdLabels.current[key];
      if (cached) {
        ids.push(cached);
        continue;
      }
      const created = await createLabel(name);
      if (!created.ok) return created.error;
      createdLabels.current[key] = created.value.id;
      ids.push(created.value.id);
    }
    return ids;
  }

  /** Cria uma tarefa (ou rotina) a partir de uma linha. Devolve a mensagem de erro, se houver. */
  async function createFromLine(
    line: string,
    withIgnored: readonly string[],
  ): Promise<{ error: string } | { message: string }> {
    const p = parseQuickAdd(line, now, offset, known, withIgnored);
    const r = resolveQuick(p, chips, catalog);
    if (!r.title) return { error: 'Escreva o que você vai fazer.' };
    const labelIds = await labelIdsFor(r);
    if (typeof labelIds === 'string') return { error: labelIds };

    const routine = buildRoutineDraft(r);
    if (routine) {
      const saved = await saveRoutine(routine);
      if (!saved.ok) return { error: saved.error };
      return { message: `Rotina criada: ${describeWeekdays(routine.days)}` };
    }
    const created = await createTask(buildQuickInput({ ...r, labelIds }, now, offset));
    if (!created.ok) return { error: created.error };
    const due = created.value.dueAt;
    return {
      message: due === null ? 'Criada: sem data' : `Criada: vence ${formatWhen(due, now)}`,
    };
  }

  async function submitLines(lines: string[], withIgnored: readonly string[]) {
    if (saving) return;
    setSaving(true);
    setError(null);
    setDone(null);
    let ok = 0;
    try {
      let last = '';
      for (const line of lines) {
        const result = await createFromLine(line, withIgnored);
        if ('error' in result) {
          setError(
            lines.length > 1
              ? `${ok} de ${lines.length} criadas. Parou em "${line}": ${result.error}`
              : result.error,
          );
          return;
        }
        ok += 1;
        last = result.message;
      }
      setDone(ok > 1 ? `${ok} tarefas criadas` : last);
      setText('');
      setIgnored([]);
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

  function submit() {
    if (!text.trim()) {
      setError('Escreva o que você vai fazer.');
      return;
    }
    void submitLines([text], activeIgnored);
  }

  function onChangeText(t: string) {
    const lines = splitPastedLines(t);
    if (lines.length >= 2) {
      // Colou várias linhas: uma tarefa por linha.
      void submitLines(lines, []);
      return;
    }
    setText(t);
    setError(null);
    setDone(null);
  }

  const tokenColor: Record<QuickAddTokenType, string> = {
    date: theme.primary,
    recurrence: theme.primary,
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
  if (resolved.recurrence && resolved.labelIds.length + resolved.missingLabels.length > 0)
    warnings.push('Rotinas ainda não guardam etiquetas: a tarefa nasce sem elas.');

  const dateLabel = describeDate(resolved, now, offset);

  function toggle(name: PickerName) {
    setPicker((p) => (p === name ? null : name));
  }

  const hasText = text.trim().length > 0;

  return (
    <>
      <Sheet visible={visible} onClose={close} maxHeightFraction={0.85}>
        {done ? (
          <AppText
            variant="label"
            accessibilityLiveRegion="polite"
            style={[styles.status, { color: theme.success }]}
          >
            {done}
          </AppText>
        ) : null}
        {error ? (
          <AppText
            variant="label"
            accessibilityRole="alert"
            style={[styles.status, { color: theme.danger }]}
          >
            {error}
          </AppText>
        ) : null}

        <View style={styles.inputRow}>
          <TextInput
            key={fieldKey}
            autoFocus
            multiline
            onChangeText={onChangeText}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder="academia amanhã 18h #Saúde @rotina p1"
            placeholderTextColor={theme.textFaint}
            accessibilityLabel="Nova tarefa"
            maxLength={400}
            style={[TypeScale.titleS, styles.input, { color: theme.text }]}
          >
            {segments.map((seg, i) => (
              <Text key={i} style={seg.type ? { color: tokenColor[seg.type] } : undefined}>
                {seg.text}
              </Text>
            ))}
          </TextInput>
          {hasText ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Criar tarefa"
              accessibilityState={{ disabled: !canSend }}
              disabled={!canSend}
              onPress={submit}
              style={[
                styles.sendButton,
                { backgroundColor: canSend ? theme.primary : theme.surfaceActive },
              ]}
            >
              <Icon name="send" size={22} color={canSend ? theme.onPrimary : theme.textFaint} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dictation.listening ? 'Parar de ouvir' : 'Ditar a tarefa'}
              onPress={() => (dictation.listening ? dictation.stop() : void dictation.start())}
              style={[
                styles.sendButton,
                { backgroundColor: dictation.listening ? theme.dangerSoft : theme.surfaceActive },
              ]}
            >
              <Icon
                name="mic"
                size={22}
                color={dictation.listening ? theme.danger : theme.textMuted}
              />
            </Pressable>
          )}
        </View>

        {dictation.listening ? (
          <AppText variant="caption" style={[styles.hint, { color: theme.primaryInk }]}>
            {dictation.partial || 'Ouvindo… fale a tarefa e o prazo.'}
          </AppText>
        ) : dictation.error ? (
          <AppText variant="caption" style={[styles.hint, { color: theme.danger }]}>
            {dictation.error}
          </AppText>
        ) : null}
        {warnings.map((w) => (
          <AppText key={w} variant="caption" style={[styles.hint, { color: theme.warning }]}>
            {w}
          </AppText>
        ))}

        {parsed.tokens.length > 0 || activeIgnored.length > 0 ? (
          <View style={styles.tokenBox}>
            <AppText variant="caption" color="textMuted">
              Toque pra desligar o que foi reconhecido
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.chipRow}
            >
              {parsed.tokens.map((t) => (
                <FilterChip
                  key={`${t.start}-${t.text}`}
                  label={t.text}
                  icon="close"
                  selected
                  onPress={() => setIgnored((list) => [...list, t.text])}
                />
              ))}
              {activeIgnored.map((t) => (
                <FilterChip
                  key={`off-${t}`}
                  label={`Reconhecer "${t}"`}
                  icon="plus"
                  onPress={() =>
                    setIgnored((list) => list.filter((i) => i.toLowerCase() !== t.toLowerCase()))
                  }
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {picker ? (
          <ScrollView style={styles.picker} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {picker === 'project' ? (
              <View style={styles.wrap}>
                {catalog.projects.map((p) => (
                  <FilterChip
                    key={p.id}
                    label={p.name}
                    icon="folder"
                    selected={p.id === effectiveProjectId}
                    onPress={() => {
                      patchChips({ projectId: p.id === 'inbox' ? null : p.id, sectionId: null });
                      setPicker(null);
                    }}
                  />
                ))}
              </View>
            ) : null}
            {picker === 'priority' ? (
              <View style={styles.wrap}>
                {([1, 2, 3, 4] as Priority[]).map((p) => (
                  <FilterChip
                    key={p}
                    label={PRIORITY_TEXT[p]}
                    icon="flag"
                    selected={(resolved.priority ?? 4) === p}
                    onPress={() => {
                      patchChips({ priority: p === 4 ? null : p });
                      setPicker(null);
                    }}
                  />
                ))}
              </View>
            ) : null}
            {picker === 'labels' ? (
              catalog.labels.length === 0 ? (
                <AppText variant="caption" color="textMuted">
                  Sem etiquetas ainda. Escreva @nome no texto pra criar.
                </AppText>
              ) : (
                <View style={styles.wrap}>
                  {catalog.labels.map((l) => {
                    const on = chips.labelIds.includes(l.id) || resolved.labelIds.includes(l.id);
                    return (
                      <FilterChip
                        key={l.id}
                        label={`@${l.name}`}
                        selected={on}
                        onPress={() =>
                          patchChips({
                            labelIds: chips.labelIds.includes(l.id)
                              ? chips.labelIds.filter((id) => id !== l.id)
                              : [...chips.labelIds, l.id],
                          })
                        }
                      />
                    );
                  })}
                </View>
              )
            ) : null}
            {picker === 'more' ? (
              <View style={styles.wrap}>
                <FilterChip
                  label={
                    resolved.deadline !== null
                      ? `Prazo ${formatWhen(resolved.deadline, now)}`
                      : 'Prazo final'
                  }
                  icon="alert"
                  selected={resolved.deadline !== null}
                  onPress={() => setPicker('deadline')}
                />
                <FilterChip
                  label={sectionName ? `Seção: ${sectionName}` : 'Seção'}
                  icon="subtask"
                  selected={sectionName !== null}
                  onPress={() => setPicker('section')}
                />
                <FilterChip
                  label="Descrição"
                  icon="edit"
                  selected={chips.description !== null}
                  onPress={() => setPicker('description')}
                />
                <FilterChip
                  label={
                    chips.durationMin !== null
                      ? `Duração ${formatDuration(chips.durationMin)}`
                      : 'Duração'
                  }
                  icon="clock"
                  selected={chips.durationMin !== null}
                  onPress={() => setPicker('duration')}
                />
              </View>
            ) : null}
            {picker === 'deadline' ? (
              <View style={styles.pickerBody}>
                <AppText variant="caption" color="textMuted">
                  A dívida nasce do prazo final. A data só organiza a semana.
                </AppText>
                <DueAtPicker
                  value={chips.deadline ?? defaultTimedDueAt(now)}
                  onChange={(deadline) => patchChips({ deadline })}
                  now={now}
                  minAt={minTimedDueAt(now)}
                />
                <FilterChip
                  label="Sem prazo final"
                  onPress={() => {
                    patchChips({ deadline: null });
                    setPicker('more');
                  }}
                />
              </View>
            ) : null}
            {picker === 'section' ? (
              projectSections.length === 0 ? (
                <AppText variant="caption" color="textMuted">
                  {projectName} não tem seções ainda.
                </AppText>
              ) : (
                <View style={styles.wrap}>
                  <FilterChip
                    label="Sem seção"
                    selected={resolved.sectionId === null}
                    onPress={() => {
                      patchChips({ sectionId: null });
                      setPicker('more');
                    }}
                  />
                  {projectSections.map((s) => (
                    <FilterChip
                      key={s.id}
                      label={s.name}
                      selected={s.id === resolved.sectionId}
                      onPress={() => {
                        patchChips({ sectionId: s.id });
                        setPicker('more');
                      }}
                    />
                  ))}
                </View>
              )
            ) : null}
            {picker === 'description' ? (
              <TextInput
                multiline
                value={chips.description ?? ''}
                onChangeText={(d) => patchChips({ description: d.length > 0 ? d : null })}
                placeholder="Detalhes da tarefa (aceita **negrito**, listas com - e links)"
                placeholderTextColor={theme.textFaint}
                accessibilityLabel="Descrição"
                maxLength={5000}
                style={[
                  TypeScale.body,
                  styles.description,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
                ]}
              />
            ) : null}
            {picker === 'duration' ? (
              <View style={styles.wrap}>
                {DURATION_PRESETS.map((m) => (
                  <FilterChip
                    key={m}
                    label={formatDuration(m)}
                    selected={chips.durationMin === m}
                    onPress={() => {
                      patchChips({ durationMin: chips.durationMin === m ? null : m });
                      setPicker('more');
                    }}
                  />
                ))}
              </View>
            ) : null}
          </ScrollView>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chipRow}
          style={styles.chips}
        >
          <FilterChip
            label={projectName}
            icon="folder"
            selected={picker === 'project' || effectiveProjectId !== 'inbox'}
            onPress={() => toggle('project')}
          />
          <FilterChip
            label={dateLabel}
            icon="calendar"
            selected={dateOpen || resolved.dateFromText || chips.date !== null}
            onPress={() => setDateOpen(true)}
          />
          <FilterChip
            label={resolved.priority ? PRIORITY_LABEL[resolved.priority] : 'Prioridade'}
            icon="flag"
            selected={picker === 'priority' || resolved.priority !== null}
            onPress={() => toggle('priority')}
          />
          <FilterChip
            label={labelNames.length > 0 ? labelNames.map((n) => `@${n}`).join(' ') : 'Etiquetas'}
            icon="label"
            selected={picker === 'labels' || labelNames.length > 0}
            onPress={() => toggle('labels')}
          />
          <FilterChip
            label="Mais"
            icon="plus"
            selected={
              ['more', 'deadline', 'section', 'description', 'duration'].includes(picker ?? '') ||
              resolved.deadline !== null ||
              chips.description !== null ||
              chips.durationMin !== null
            }
            onPress={() => toggle('more')}
          />
        </ScrollView>
      </Sheet>

      <DateSheet
        visible={dateOpen}
        onClose={() => setDateOpen(false)}
        value={chips.date}
        now={now}
        offset={offset}
        onPick={(date) => patchChips({ date })}
      />
    </>
  );
}

function describeDate(resolved: QuickResolved, now: number, offset: UtcOffsetMinutes): string {
  if (resolved.recurrence) {
    const when = resolved.time
      ? ` ${resolved.time.hour}h${resolved.time.minute ? String(resolved.time.minute).padStart(2, '0') : ''}`
      : '';
    return `Repete: ${describeWeekdays(resolved.recurrence)}${when}`;
  }
  const date: DateChoice | null = resolved.date;
  if (date === null) return 'Hoje';
  if (date.kind === 'none') return 'Sem data';
  if (date.kind === 'timed') return capitalize(formatWhen(date.dueAt, now));
  const at = dateInstant(date, now, offset);
  return at === null ? 'Sem data' : capitalize(formatDay(at, now));
}

const styles = StyleSheet.create({
  status: { paddingBottom: Space.s2 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.s2 },
  input: { flex: 1, maxHeight: 120, paddingVertical: Space.s2, textAlignVertical: 'top' },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { paddingTop: Space.s1 },
  tokenBox: { gap: Space.s1, paddingTop: Space.s2 },
  picker: { maxHeight: 280, marginTop: Space.s2 },
  pickerBody: { gap: Space.s3, paddingBottom: Space.s2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2, paddingVertical: Space.s1 },
  chips: { flexGrow: 0, marginTop: Space.s3 },
  chipRow: { gap: Space.s2, alignItems: 'center', paddingVertical: Space.s1 },
  description: {
    minHeight: 96,
    maxHeight: 200,
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: Space.s3,
    textAlignVertical: 'top',
  },
});
