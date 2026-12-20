// Lista das regras por app da tela Controle de uso: pra cada app, o que bloquear
// (inteiro ou só Reels/Shorts) e, se `showWhen` deixar, quando (sempre ou com
// dívida). Desde o ADR 0011 a escolha de "quando" só aparece em regra "sempre"
// antiga do contrato; o resto é decidido pela seção onde a regra está.
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { ChoiceChips, type ChipOption } from '@/components/choice-chips';
import { Spacing } from '@/constants/theme';
import type { AppRule, BlockScope, BlockWhen } from '@/core/rules-engine';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';

import { shortVideoName } from './format';
import { iconUri } from './use-installed-apps';

const WHEN_OPTIONS: ChipOption<BlockWhen>[] = [
  { value: 'debt', label: 'Com dívida', description: 'tarefa atrasada' },
  { value: 'always', label: 'Sempre', description: 'o tempo todo' },
];

export function RuleList({
  rules,
  installed,
  onChange,
  disabled,
  showWhen = () => true,
  removeLabel = 'Tirar',
}: {
  rules: AppRule[];
  installed: InstalledApp[];
  onChange: (next: AppRule[]) => void;
  disabled?: boolean;
  /** Mostra a escolha de "quando" nesta regra? */
  showWhen?: (rule: AppRule) => boolean;
  removeLabel?: string;
}) {
  const sorted = [...rules].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  const update = (packageName: string, patch: Partial<AppRule>) =>
    onChange(rules.map((r) => (r.packageName === packageName ? { ...r, ...patch } : r)));
  const remove = (packageName: string) =>
    onChange(rules.filter((r) => r.packageName !== packageName));

  // Apps que não estão neste celular ficam numa linha só no fim: a regra continua
  // valendo (se instalar, bloqueia), mas não ocupa a tela com escolhas inúteis.
  // Lista de instalados vazia = a leitura falhou; aí mostra tudo como antes.
  const present = new Set(installed.map((a) => a.package));
  const isAbsent = (r: AppRule) => installed.length > 0 && !present.has(r.packageName);
  const shown = sorted.filter((r) => !isAbsent(r));
  const absent = sorted.filter(isAbsent);

  return (
    <View style={styles.list}>
      {shown.map((rule) => (
        <RuleCard
          key={rule.packageName}
          rule={rule}
          app={installed.find((a) => a.package === rule.packageName)}
          disabled={disabled}
          showWhen={showWhen(rule)}
          removeLabel={removeLabel}
          onScope={(scope) => update(rule.packageName, { scope })}
          onWhen={(when) => update(rule.packageName, { when })}
          onRemove={() => remove(rule.packageName)}
        />
      ))}
      {absent.length > 0 ? (
        <AbsentCard
          rules={absent}
          disabled={disabled}
          removeLabel={removeLabel}
          onRemove={remove}
        />
      ) : null}
    </View>
  );
}

function AbsentCard({
  rules,
  disabled,
  removeLabel,
  onRemove,
}: {
  rules: AppRule[];
  disabled?: boolean;
  removeLabel: string;
  onRemove: (packageName: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, styles.absent, { borderColor: theme.border }]}>
      <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
        Não estão neste celular (bloqueiam se você instalar)
      </Text>
      {rules.map((rule) => (
        <View key={rule.packageName} style={styles.absentRow}>
          <Text style={[styles.absentLabel, { color: theme.text }]} numberOfLines={1}>
            {rule.label}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Tirar ${rule.label} do controle`}
            disabled={disabled}
            onPress={() => onRemove(rule.packageName)}
            hitSlop={8}
            style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.5 : 1 }]}
          >
            <Text style={[styles.removeText, { color: theme.textSecondary }]}>{removeLabel}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function RuleCard({
  rule,
  app,
  disabled,
  showWhen,
  removeLabel,
  onScope,
  onWhen,
  onRemove,
}: {
  rule: AppRule;
  app: InstalledApp | undefined;
  disabled?: boolean;
  showWhen: boolean;
  removeLabel: string;
  onScope: (scope: BlockScope) => void;
  onWhen: (when: BlockWhen) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const shortName = shortVideoName(rule.packageName);
  // Reels e Shorts dependem do Accessibility, que a variante loja não tem.
  const canShortVideo = shortName !== null && variantFeatures.contentTargets;
  const uri = iconUri(app);
  const scopeOptions: ChipOption<BlockScope>[] = [
    { value: 'short_video', label: `Só ${shortName ?? 'vídeo curto'}` },
    { value: 'app', label: 'App inteiro' },
  ];

  return (
    <View
      style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
    >
      <View style={styles.header}>
        {uri ? (
          <Image source={{ uri }} style={styles.icon} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]} />
        )}
        <View style={styles.titleBox}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {rule.label}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tirar ${rule.label} do controle`}
          disabled={disabled}
          onPress={onRemove}
          hitSlop={8}
          style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Text style={[styles.removeText, { color: theme.textSecondary }]}>{removeLabel}</Text>
        </Pressable>
      </View>

      {canShortVideo ? (
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>O que bloquear</Text>
          <ChoiceChips
            layout="segmented"
            accessibilityLabel={`O que bloquear no ${rule.label}`}
            options={scopeOptions}
            value={rule.scope}
            onChange={onScope}
          />
        </View>
      ) : (
        <Text style={[styles.note, { color: theme.textSecondary }]}>
          {variantFeatures.contentTargets
            ? 'Bloqueia o app inteiro. Bloquear só uma parte do app dá apenas nos Reels do Instagram e nos Shorts do YouTube.'
            : 'Bloqueia o app inteiro.'}
        </Text>
      )}

      {showWhen ? (
        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Quando</Text>
          <ChoiceChips
            layout="segmented"
            accessibilityLabel={`Quando bloquear o ${rule.label}`}
            options={WHEN_OPTIONS}
            value={rule.when}
            onChange={onWhen}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.three },
  card: { borderRadius: 16, borderWidth: 1, padding: Spacing.three, gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  icon: { width: 40, height: 40, borderRadius: 10 },
  titleBox: { flex: 1 },
  title: { fontSize: 17, fontWeight: 600 },
  note: { fontSize: 13 },
  remove: { paddingHorizontal: Spacing.two, minHeight: 44, justifyContent: 'center' },
  removeText: { fontSize: 14, fontWeight: 600 },
  field: { gap: Spacing.two },
  fieldLabel: { fontSize: 13, fontWeight: 600 },
  absent: { gap: Spacing.one, borderStyle: 'dashed' },
  absentRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  absentLabel: { flex: 1, fontSize: 15 },
});
