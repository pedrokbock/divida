// Seção "Categorias" da aba Bloqueio (ADR 0015): pra cada categoria, Livre, Só com
// dívida ou Sempre. A regra mora no contrato: endurecer vale na hora, afrouxar só
// depois da trava de 21 dias e com espera de 24h. Antes de gravar, mostra qual dos
// dois casos é (previewCategoryRule).
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChips, type ChipOption } from '@/components/choice-chips';
import { Section } from '@/components/section';
import { Spacing } from '@/constants/theme';
import {
  ALL_APP_CATEGORIES,
  CATEGORY_LABELS,
  type AppCategory,
  type BlockWhen,
  type CategoryRule,
  type Contract,
} from '@/core/rules-engine';
import { describePlannedChange, formatDayTime } from '@/features/contract/format';
import { requireFeature } from '@/features/permissions';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

import { CategoryAppsModal } from './category-apps';
import { categoryRulesOf, previewCategoryRule, setCategoryRule } from './categories';

type Choice = 'free' | BlockWhen;

const OPTIONS: ChipOption<Choice>[] = [
  { value: 'free', label: 'Livre' },
  { value: 'debt', label: 'Com dívida' },
  { value: 'always', label: 'Sempre' },
];

const WHEN_TEXT: Record<Choice, string> = {
  free: 'livre',
  debt: 'só com dívida',
  always: 'sempre bloqueada',
};

function choiceOf(rules: readonly CategoryRule[], category: AppCategory): Choice {
  return rules.find((r) => r.category === category)?.when ?? 'free';
}

/** Redes sociais e vídeo têm Instagram e YouTube, que dependem do serviço de Reels/Shorts. */
function featureFor(category: AppCategory) {
  return (category === 'social' || category === 'video') && variantFeatures.contentTargets
    ? ('blockShortVideo' as const)
    : ('blockApps' as const);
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

export function CategoriesSection({
  active,
  scheduled,
}: {
  active: Contract | null;
  scheduled: Contract | null;
}) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState(false);
  const rules = categoryRulesOf(active);
  const scheduledRules = scheduled ? categoryRulesOf(scheduled) : null;

  async function choose(category: AppCategory, choice: Choice) {
    if (busy || choice === choiceOf(rules, category)) return;
    const when = choice === 'free' ? null : choice;
    setBusy(true);
    try {
      // Só pede permissão ao ligar ou apertar; soltar a categoria não precisa.
      if (when !== null && !(await requireFeature(featureFor(category)))) return;
      const preview = await previewCategoryRule(category, when);
      if (!preview.ok) {
        Alert.alert('Não dá pra aplicar', preview.error);
        return;
      }
      const effect = describePlannedChange(preview.value, now(), {
        hasActive: active !== null,
        scheduled,
      });
      const ok = await confirm(
        `${CATEGORY_LABELS[category]}: ${WHEN_TEXT[choice]}?`,
        effect,
        'Confirmar',
      );
      if (!ok) return;
      const result = await setCategoryRule(category, when);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
    } catch (e) {
      console.warn('[categorias] erro ao mudar a regra', e);
      Alert.alert('Erro', 'Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Categorias"
      hint="Uma regra vale pra todos os apps da categoria, mesmo os que você instalar depois. Apps isentos (mensagens, bancos, mapas) nunca bloqueiam. Endurecer vale na hora; afrouxar só depois da trava de 21 dias e com espera de 24h."
    >
      {ALL_APP_CATEGORIES.map((category) => {
        const current = choiceOf(rules, category);
        const next = scheduledRules ? choiceOf(scheduledRules, category) : current;
        return (
          <View key={category} style={styles.row}>
            <Text style={[styles.name, { color: theme.text }]}>{CATEGORY_LABELS[category]}</Text>
            <ChoiceChips
              layout="segmented"
              accessibilityLabel={`Bloqueio de ${CATEGORY_LABELS[category]}`}
              options={OPTIONS}
              value={current}
              onChange={(c) => void choose(category, c)}
            />
            {scheduled && next !== current ? (
              <Text style={[styles.note, { color: theme.warning }]}>
                Passa a {WHEN_TEXT[next]} em {formatDayTime(scheduled.effectiveAt)}.
              </Text>
            ) : null}
          </View>
        );
      })}
      <Text style={[styles.note, { color: theme.textSecondary }]}>
        Instagram e YouTube numa categoria perdem só o vídeo curto (Reels e Shorts), nunca o app
        inteiro. Pra bloquear o app todo, use a lista de apps.
      </Text>
      <Button label="Ver apps por categoria" variant="secondary" onPress={() => setListing(true)} />
      <CategoryAppsModal visible={listing} onClose={() => setListing(false)} />
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.two },
  name: { fontSize: 16, fontWeight: 600 },
  note: { fontSize: 13, lineHeight: 18 },
});
