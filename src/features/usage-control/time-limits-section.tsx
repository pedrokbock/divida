// Seção "Limite por dia" da aba Bloqueio (ADR 0017). Pra cada app ou categoria:
// quanto tempo por dia. Estourou, o app (ou só Reels/Shorts) bloqueia até meia-noite.
// O limite mora no contrato: pôr ou diminuir vale na hora; tirar ou aumentar só
// depois da trava de 21 dias e com espera de 24h (previewTimeLimit mostra qual).
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { Button } from '@/components/button';
import { ChoiceChips, type ChipOption } from '@/components/choice-chips';
import { Section } from '@/components/section';
import { Spacing } from '@/constants/theme';
import {
  ALL_APP_CATEGORIES,
  CATEGORY_LABELS,
  formatLimit,
  shortVideoTarget,
  timeLimitKey,
  timeLimitLabel,
  type AppCategory,
  type BlockScope,
  type Contract,
  type TimeLimitRule,
} from '@/core/rules-engine';
import { AppPicker } from '@/features/contract/app-picker';
import { describePlannedChange, formatDayTime, shortVideoName } from '@/features/contract/format';
import { requireFeature } from '@/features/permissions';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

import { previewTimeLimit, setTimeLimit, timeLimitsOf } from './time-limits';

const MINUTES = [5, 10, 15, 30, 45, 60, 90, 120];
const DURATIONS: ChipOption<number>[] = MINUTES.map((m) => ({
  value: m,
  label: formatLimit(m * 60_000),
}));
const SCOPES: ChipOption<BlockScope>[] = [
  { value: 'short_video', label: 'Só vídeo curto' },
  { value: 'app', label: 'App inteiro' },
];

/** O que está sendo montado: o limite (alvo e efeito) e os minutos escolhidos. */
interface Draft {
  limit: TimeLimitRule;
  minutes: number;
}

function describeLimit(rule: TimeLimitRule): string {
  const time = `${formatLimit(rule.dailyMs)} por dia`;
  if ('category' in rule.target) return `${time}, soma dos apps da categoria`;
  if (rule.target.scope === 'short_video') {
    return `${time}, depois barra só ${shortVideoName(rule.target.packageName) ?? 'o vídeo curto'}`;
  }
  return `${time}, depois barra o app`;
}

function confirm(title: string, message: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        { text: okLabel, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export function TimeLimitsSection({
  active,
  scheduled,
  installed,
  loadingApps,
}: {
  active: Contract | null;
  scheduled: Contract | null;
  installed: InstalledApp[];
  loadingApps: boolean;
}) {
  const theme = useTheme();
  const limits = timeLimitsOf(active);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [byCategory, setByCategory] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  function startApp(app: InstalledApp) {
    const canShort = shortVideoTarget(app.package) !== null && variantFeatures.contentTargets;
    const scope: BlockScope = canShort ? 'short_video' : 'app';
    setDraft({
      limit: { target: { packageName: app.package, label: app.label, scope }, dailyMs: 0 },
      minutes: 30,
    });
  }

  function startCategory(category: AppCategory) {
    setByCategory(false);
    setDraft({ limit: { target: { category }, dailyMs: 0 }, minutes: 30 });
  }

  /** Salva (`minutes` null tira) depois de mostrar se vale na hora ou só depois da espera. */
  async function apply(limit: TimeLimitRule, minutes: number | null) {
    if (busy) return;
    setBusy(true);
    try {
      const dailyMs = minutes === null ? null : minutes * 60_000;
      if (dailyMs !== null) {
        const scope = 'category' in limit.target ? 'app' : limit.target.scope;
        const feature = scope === 'short_video' ? 'blockShortVideo' : 'blockApps';
        if (!(await requireFeature(feature))) return;
      }
      const preview = await previewTimeLimit(limit, dailyMs);
      if (!preview.ok) {
        Alert.alert('Não dá pra aplicar', preview.error);
        return;
      }
      const effect = describePlannedChange(preview.value, now(), {
        hasActive: active !== null,
        scheduled,
      });
      const what =
        dailyMs === null
          ? `Tirar o limite de ${timeLimitLabel(limit)}?`
          : `${timeLimitLabel(limit)}: ${formatLimit(dailyMs)} por dia?`;
      if (!(await confirm(what, effect, 'Confirmar'))) return;
      const result = await setTimeLimit(limit, dailyMs);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
      else setDraft(null);
    } catch (e) {
      console.warn('[limite] erro ao mudar o limite', e);
      Alert.alert('Erro', 'Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  const draftIsApp = draft !== null && !('category' in draft.limit.target);
  const draftCanShort =
    draft !== null &&
    'packageName' in draft.limit.target &&
    shortVideoTarget(draft.limit.target.packageName) !== null &&
    variantFeatures.contentTargets;

  return (
    <Section
      title="Limite por dia"
      count={limits.length}
      hint="Estourou o tempo, o app bloqueia até meia-noite. O Android mede o app inteiro, não só os Reels. Pôr ou diminuir vale na hora; tirar ou aumentar só depois da trava de 21 dias e com espera de 24h."
    >
      {limits.length === 0 && draft === null ? (
        <Text style={[styles.note, { color: theme.textSecondary }]}>
          Nenhum limite ainda. Ex.: Instagram, 10 min por dia, barrando só os Reels.
        </Text>
      ) : null}

      {limits.map((rule) => (
        <View key={timeLimitKey(rule)} style={styles.row}>
          <Text style={[styles.name, { color: theme.text }]}>{timeLimitLabel(rule)}</Text>
          <Text style={[styles.note, { color: theme.textSecondary }]}>{describeLimit(rule)}</Text>
          <View style={styles.actions}>
            <Button
              label="Mudar"
              variant="secondary"
              disabled={busy}
              onPress={() => setDraft({ limit: rule, minutes: Math.round(rule.dailyMs / 60_000) })}
            />
            <Button
              label="Tirar"
              variant="secondary"
              disabled={busy}
              onPress={() => void apply(rule, null)}
            />
          </View>
        </View>
      ))}

      {scheduled && timeLimitsOf(scheduled).length !== limits.length ? (
        <Text style={[styles.note, { color: theme.warning }]}>
          Mudança de limites agendada para {formatDayTime(scheduled.effectiveAt)}.
        </Text>
      ) : null}

      {draft !== null ? (
        <View style={styles.row}>
          <Text style={[styles.name, { color: theme.text }]}>{timeLimitLabel(draft.limit)}</Text>
          <ChoiceChips
            accessibilityLabel="Tempo por dia"
            options={DURATIONS}
            value={draft.minutes}
            onChange={(minutes) => setDraft({ ...draft, minutes })}
          />
          {draftIsApp && draftCanShort ? (
            <ChoiceChips
              layout="segmented"
              accessibilityLabel="O que barrar ao estourar"
              options={SCOPES}
              value={'scope' in draft.limit.target ? draft.limit.target.scope : 'app'}
              onChange={(scope) => {
                if ('packageName' in draft.limit.target) {
                  setDraft({
                    ...draft,
                    limit: { ...draft.limit, target: { ...draft.limit.target, scope } },
                  });
                }
              }}
            />
          ) : null}
          <View style={styles.actions}>
            <Button
              label="Salvar limite"
              variant="primary"
              loading={busy}
              onPress={() => void apply(draft.limit, draft.minutes)}
            />
            <Button
              label="Cancelar"
              variant="secondary"
              disabled={busy}
              onPress={() => setDraft(null)}
            />
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            label="Limite por app"
            variant="secondary"
            disabled={busy}
            onPress={() => setPicking(true)}
          />
          <Button
            label="Limite por categoria"
            variant="secondary"
            disabled={busy}
            onPress={() => setByCategory((v) => !v)}
          />
        </View>
      )}

      {byCategory && draft === null ? (
        <ChoiceChips<AppCategory>
          accessibilityLabel="Categoria do limite"
          options={ALL_APP_CATEGORIES.filter(
            (c) => !limits.some((l) => 'category' in l.target && l.target.category === c),
          ).map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
          value={null}
          onChange={startCategory}
        />
      ) : null}

      <AppPicker
        visible={picking}
        apps={installed}
        loading={loadingApps}
        exclude={limits.flatMap((l) => ('packageName' in l.target ? [l.target.packageName] : []))}
        onClose={() => setPicking(false)}
        onPick={(app) => {
          setPicking(false);
          startApp(app);
        }}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.two },
  name: { fontSize: 16, fontWeight: 600 },
  note: { fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
});
