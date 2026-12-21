// Folha "Adicionar limite" (e editar): escolhe VÁRIOS apps e categorias (abas, busca,
// "Selecionar tudo", botão fixo "Selecionar (n)"), o tempo por dia numa roda de horas e
// minutos, um nome opcional e, no primeiro limite sem contrato, o passo "isso vira
// contrato de 21 dias" com confirmação explícita. As permissões só são pedidas ao
// Salvar, nunca antes.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { AppText, Button, Card, Chip, FilterChip, Icon, Sheet } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import {
  ALL_APP_CATEGORIES,
  CATEGORY_LABELS,
  isCategoryExempt,
  targetKey,
  targetLabel,
  type AppCategory,
  type CategoryApp,
  type Contract,
  type TimeLimitRule,
} from '@/core/rules-engine';
import { describePlannedChange, shortVideoName } from '@/features/contract/format';
import { iconUri } from '@/features/contract/use-installed-apps';
import { requirePermission } from '@/features/permissions';
import { essentialFor } from '@/features/permissions/requirements';
import { variantFeatures } from '@/features/variant';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';

import { categoryMembers, type CategoryMembers } from './category-members';
import { CategoryMembersList, membersSummary } from './category-members-list';
import { signingRules } from './contract-defaults';
import {
  allAppsSelected,
  appTarget,
  buildLimit,
  describeHm,
  emptySelection,
  featureForLimit,
  isValidDaily,
  msToHm,
  pickableApps,
  selectionOf,
  toggleAllApps,
  toggleTarget,
  type HoursMinutes,
  type Selection,
} from './limit-form';
import { ContractStepBody } from './contract-step';
import { previewTimeLimits, saveTimeLimits, upsertLimit } from './time-limits';
import { TimeWheel } from './time-wheel';

type Step = 'pick' | 'time' | 'contract';
type Tab = 'apps' | 'cats';

export interface LimitSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Limite que está sendo editado; null = limite novo. */
  editing: TimeLimitRule | null;
  /** Limites que já existem (a lista inteira, pra gravar a lista nova). */
  existing: readonly TimeLimitRule[];
  installed: InstalledApp[];
  loadingApps: boolean;
  /** Categoria efetiva dos apps, pra contar quantos há em cada categoria. */
  categoryApps: readonly CategoryApp[];
  active: Contract | null;
  scheduled: Contract | null;
}

/** Monta de novo (key) a cada abertura: o estado nasce do limite editado ou vazio. */
export function LimitSheet(props: LimitSheetProps) {
  const theme = useTheme();
  const guard = useGuardStatus();
  const { height } = useWindowDimensions();
  const { editing, existing, installed, categoryApps, active, scheduled } = props;

  const [step, setStep] = useState<Step>(editing ? 'time' : 'pick');
  const [tab, setTab] = useState<Tab>('apps');
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<Selection>(() =>
    editing ? selectionOf(editing) : emptySelection(),
  );
  const [hm, setHm] = useState<HoursMinutes>(() =>
    editing ? msToHm(editing.dailyMs) : { hours: 0, minutes: 30 },
  );
  const [name, setName] = useState(editing?.name ?? '');
  const [scopes, setScopes] = useState<Record<string, 'app' | 'short_video'>>({});
  const [uniqueId] = useState(() => newId());
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [effect, setEffect] = useState<string | null>(null);

  const contentTargets = variantFeatures.contentTargets;
  const initialRules = useMemo(
    () =>
      signingRules(
        contentTargets,
        installed.map((a) => a.package),
      ),
    [contentTargets, installed],
  );

  const built = useMemo(
    () => buildLimit({ editing, selection, hm, name, uniqueId, scopes }),
    [editing, selection, hm, name, uniqueId, scopes],
  );

  // Texto do efeito (vale na hora ou só depois da espera), recalculado ao mexer.
  useEffect(() => {
    if (step === 'pick' || !built.ok) return;
    let alive = true;
    const next = upsertLimit(existing, built.value);
    void previewTimeLimits(next, initialRules).then((preview) => {
      if (!alive) return;
      setEffect(
        preview.ok
          ? describePlannedChange(preview.value, now(), { hasActive: active !== null, scheduled })
          : preview.error,
      );
    });
    return () => {
      alive = false;
    };
  }, [step, built, existing, initialRules, active, scheduled]);

  const shownEffect = step !== 'pick' && built.ok ? effect : null;

  const shownApps = useMemo(
    () =>
      pickableApps(
        installed.map((a) => ({ package: a.package, label: a.label })),
        query,
      ),
    [installed, query],
  );
  const iconOf = useMemo(() => new Map(installed.map((a) => [a.package, a] as const)), [installed]);

  const appCount = [...selection.values()].filter((t) => 'packageName' in t).length;
  const catCount = selection.size - appCount;

  const [openCat, setOpenCat] = useState<AppCategory | null>(null);
  const membersOf = useMemo(
    () =>
      Object.fromEntries(
        ALL_APP_CATEGORIES.map((c) => [c, categoryMembers(c, categoryApps, installed)]),
      ) as Record<AppCategory, CategoryMembers>,
    [categoryApps, installed],
  );

  async function askPermissions(limit: TimeLimitRule): Promise<boolean> {
    const needed = essentialFor([featureForLimit(limit)]);
    const missing = needed.filter((k) => guard.missing.includes(k));
    const wantsNotifications = guard.missing.includes('notifications');
    if (missing.length === 0 && !wantsNotifications) return true;
    // O guia de permissões é outra tela: a folha sai da frente e volta depois.
    setHidden(true);
    try {
      if (missing.length > 0) {
        const ok = await requirePermission(needed, { feature: featureForLimit(limit) });
        if (!ok) return false;
      }
      // Notificação é só pro aviso "faltam 5 min": se negar, o limite salva do mesmo jeito.
      if (wantsNotifications) await requirePermission('notifications');
      return true;
    } finally {
      setHidden(false);
    }
  }

  async function save() {
    if (!built.ok) {
      setError(built.error);
      return;
    }
    if (active === null && step !== 'contract') {
      setError(null);
      setStep('contract');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!(await askPermissions(built.value))) {
        setError('Sem a permissão o limite não bloqueia. Nada foi salvo.');
        return;
      }
      const result = await saveTimeLimits(upsertLimit(existing, built.value), initialRules);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      props.onClose();
    } catch (e) {
      console.warn('[limite] erro ao salvar o limite', e);
      setError('Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  const title =
    step === 'pick'
      ? 'Adicionar limite'
      : step === 'contract'
        ? 'Isso vira contrato de 21 dias'
        : editing
          ? 'Mudar limite'
          : 'Quanto tempo por dia?';

  const listHeight = Math.min(height * 0.42, 380);
  const shortTargets = [...selection.values()].filter(
    (t) => 'packageName' in t && shortVideoName(t.packageName) !== null && contentTargets,
  );

  return (
    <Sheet
      visible={props.visible && !hidden}
      onClose={busy ? () => undefined : props.onClose}
      title={title}
      maxHeightFraction={0.94}
    >
      {step === 'pick' ? (
        <View style={styles.stack}>
          <View style={styles.tabs}>
            <FilterChip
              label={`Aplicativos${appCount > 0 ? ` (${appCount})` : ''}`}
              selected={tab === 'apps'}
              onPress={() => setTab('apps')}
            />
            <FilterChip
              label={`Categorias${catCount > 0 ? ` (${catCount})` : ''}`}
              selected={tab === 'cats'}
              onPress={() => setTab('cats')}
            />
          </View>

          {tab === 'apps' ? (
            <>
              <View style={styles.searchRow}>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar app"
                  placeholderTextColor={theme.textFaint}
                  accessibilityLabel="Buscar app"
                  autoCorrect={false}
                  style={[
                    styles.search,
                    {
                      backgroundColor: theme.surfaceSunken,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                />
                <Button
                  label={allAppsSelected(selection, shownApps) ? 'Limpar' : 'Selecionar tudo'}
                  variant="ghost"
                  size="sm"
                  onPress={() => setSelection(toggleAllApps(selection, shownApps, contentTargets))}
                />
              </View>
              <FlatList
                style={{ height: listHeight }}
                data={shownApps}
                keyExtractor={(a) => a.package}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={14}
                ListEmptyComponent={
                  <AppText color="textMuted" style={styles.empty}>
                    {props.loadingApps ? 'Carregando apps...' : 'Nenhum app encontrado.'}
                  </AppText>
                }
                renderItem={({ item }) => {
                  const target = appTarget(item, contentTargets);
                  const on = selection.has(targetKey(target));
                  const uri = iconUri(iconOf.get(item.package));
                  return (
                    <PickRow
                      label={item.label}
                      hint={isCategoryExempt(item.package) ? 'Isento da categoria' : undefined}
                      selected={on}
                      onPress={() => setSelection(toggleTarget(selection, target))}
                      leading={
                        uri ? (
                          <Image source={{ uri }} style={styles.appIcon} />
                        ) : (
                          <View
                            style={[styles.appIcon, { backgroundColor: theme.surfaceActive }]}
                          />
                        )
                      }
                    />
                  );
                }}
              />
            </>
          ) : (
            <View style={{ minHeight: listHeight }}>
              {ALL_APP_CATEGORIES.map((category) => {
                const target = { category } as const;
                const members = membersOf[category];
                const expanded = openCat === category;
                return (
                  <View key={category}>
                    <PickRow
                      label={CATEGORY_LABELS[category]}
                      hint={membersSummary(members)}
                      selected={selection.has(targetKey(target))}
                      onPress={() => setSelection(toggleTarget(selection, target))}
                      leading={
                        <View
                          style={[
                            styles.appIcon,
                            styles.catIcon,
                            { backgroundColor: theme.surfaceActive },
                          ]}
                        >
                          <Icon name="grid" size={22} color={theme.textMuted} />
                        </View>
                      }
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      accessibilityLabel={`${expanded ? 'Esconder' : 'Ver'} os apps de ${CATEGORY_LABELS[category]}`}
                      onPress={() => setOpenCat(expanded ? null : category)}
                      style={styles.seeApps}
                    >
                      <AppText variant="bodyMedium" color="primaryInk">
                        {expanded ? 'Esconder apps' : 'Ver quais apps'}
                      </AppText>
                      <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
                        <Icon name="chevron-down" size={16} color={theme.textMuted} />
                      </View>
                    </Pressable>
                    {expanded ? (
                      <View style={styles.members}>
                        <CategoryMembersList members={members} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          <Button
            label={selection.size > 0 ? `Selecionar (${selection.size})` : 'Selecionar'}
            fullWidth
            disabled={selection.size === 0}
            onPress={() => setStep('time')}
          />
        </View>
      ) : null}

      {step === 'time' ? (
        <ScrollView
          style={{ maxHeight: height * 0.72 }}
          contentContainerStyle={styles.stack}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <View style={styles.targets}>
            {[...selection.values()].map((t) => (
              <Chip key={targetKey(t)} label={targetLabel(t)} />
            ))}
            {!editing ? (
              <Button label="Alterar" variant="ghost" size="sm" onPress={() => setStep('pick')} />
            ) : null}
          </View>

          <AppText variant="display" style={styles.bigTime} accessibilityLiveRegion="polite">
            {describeHm(hm)}
          </AppText>
          <TimeWheel value={hm} onChange={setHm} />
          {!isValidDaily(hm) ? (
            <AppText variant="caption" color="danger" style={styles.center}>
              Escolha de 1 minuto até 23h59 por dia.
            </AppText>
          ) : null}

          {shortTargets.length > 0 ? (
            <View style={styles.stack}>
              {shortTargets.map((t) => {
                if (!('packageName' in t)) return null;
                const key = targetKey(t);
                const scope = scopes[key] ?? t.scope;
                const short = shortVideoName(t.packageName) ?? 'vídeo curto';
                return (
                  <View key={key} style={styles.scopeRow}>
                    <AppText variant="bodyMedium" style={styles.flex}>
                      {t.label}, ao estourar:
                    </AppText>
                    <FilterChip
                      label={`Só ${short}`}
                      selected={scope === 'short_video'}
                      onPress={() => setScopes({ ...scopes, [key]: 'short_video' })}
                    />
                    <FilterChip
                      label="App inteiro"
                      selected={scope === 'app'}
                      onPress={() => setScopes({ ...scopes, [key]: 'app' })}
                    />
                  </View>
                );
              })}
              <AppText variant="caption" color="textMuted">
                O Android mede o app inteiro (feed, direct e vídeos), não só o vídeo curto. O tempo
                conta o app todo; ao estourar, barra só o que você escolheu.
              </AppText>
            </View>
          ) : null}

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Nome (opcional)"
            placeholderTextColor={theme.textFaint}
            accessibilityLabel="Nome do limite, opcional"
            maxLength={40}
            style={[
              styles.search,
              {
                backgroundColor: theme.surfaceSunken,
                color: theme.text,
                borderColor: theme.border,
              },
            ]}
          />

          <AppText variant="caption" color="textMuted">
            Você recebe um aviso uns 5 minutos antes de o limite acabar.
          </AppText>

          {shownEffect ? (
            <Card
              variant="tonal"
              tone={built.ok && shownEffect.includes('afrouxa') ? 'warning' : 'primary'}
            >
              <AppText variant="caption">{shownEffect}</AppText>
            </Card>
          ) : null}
          {error ? (
            <AppText variant="caption" color="danger">
              {error}
            </AppText>
          ) : null}

          <Button
            label={active === null ? 'Continuar' : 'Salvar limite'}
            fullWidth
            loading={busy}
            disabled={!built.ok}
            onPress={() => void save()}
          />
        </ScrollView>
      ) : null}

      {step === 'contract' ? (
        <ScrollView style={{ maxHeight: height * 0.72 }}>
          <ContractStepBody
            debtRules={initialRules}
            busy={busy}
            error={error}
            onConfirm={() => void save()}
            onBack={() => setStep('time')}
          />
        </ScrollView>
      ) : null}
    </Sheet>
  );
}

function PickRow({
  label,
  hint,
  selected,
  onPress,
  leading,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  leading: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={onPress}
      style={styles.pickRow}
    >
      {leading}
      <View style={styles.flex}>
        <AppText variant="bodyMedium" numberOfLines={1}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <View
        style={[
          styles.check,
          selected
            ? { backgroundColor: theme.primary, borderColor: theme.primary }
            : { borderColor: theme.borderStrong },
        ]}
      >
        {selected ? <Icon name="check" size={16} color={theme.onPrimary} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.s3, paddingBottom: Space.s2 },
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: Space.s2 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: Space.s2 },
  search: {
    flex: 1,
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: Space.s3,
    fontSize: 16,
  },
  pickRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s3,
    paddingVertical: Space.s2,
  },
  appIcon: { width: 40, height: 40, borderRadius: Radius.xs },
  seeApps: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s1,
    minHeight: 36,
    paddingLeft: 40 + Space.s3,
  },
  members: { paddingLeft: 40 + Space.s3, paddingBottom: Space.s2 },
  catIcon: { alignItems: 'center', justifyContent: 'center' },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { paddingVertical: Space.s6, textAlign: 'center' },
  targets: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.s2 },
  bigTime: { textAlign: 'center' },
  center: { textAlign: 'center' },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.s2 },
});
