// Seção "Categorias" da aba Bloqueio (ADR 0015): pra cada categoria, Livre, Só com
// dívida ou Sempre. A regra mora no contrato: endurecer vale na hora, afrouxar só
// depois da trava de 21 dias e com espera de 24h. Antes de gravar, mostra qual dos
// dois casos é (previewCategoryRule).
import { useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChips, type ChipOption } from '@/components/choice-chips';
import { Section } from '@/components/section';
import { AppText, Button as UiButton, Sheet } from '@/components/ui';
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
import { useInstalledApps } from '@/features/contract/use-installed-apps';
import { requireFeature } from '@/features/permissions';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

import { CategoryAppsModal } from './category-apps';
import {
  categoryRulesOf,
  previewCategoryRule,
  setCategoryRule,
  useCategoryRows,
} from './categories';
import { categoryMembers } from './category-members';
import { CategoryMembersList, membersSummary } from './category-members-list';
import { rowsToCategoryApps } from './categories-mapping';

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
  const { apps: installed } = useInstalledApps();
  const categoryRows = useCategoryRows();
  const categoryApps = useMemo(() => rowsToCategoryApps(categoryRows), [categoryRows]);
  const [review, setReview] = useState<{
    category: AppCategory;
    title: string;
    effect: string;
  } | null>(null);
  const reviewDone = useRef<((ok: boolean) => void) | null>(null);

  /** Folha de confirmação: efeito da mudança + os apps que a categoria alcança. */
  function askReview(category: AppCategory, title: string, effect: string): Promise<boolean> {
    return new Promise((resolve) => {
      reviewDone.current = resolve;
      setReview({ category, title, effect });
    });
  }
  function answer(ok: boolean) {
    reviewDone.current?.(ok);
    reviewDone.current = null;
    setReview(null);
  }
  const rules = categoryRulesOf(active);
  const scheduledRules = scheduled ? categoryRulesOf(scheduled) : null;

  const members = (category: AppCategory) => categoryMembers(category, categoryApps, installed);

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
      const ok = await askReview(
        category,
        `${CATEGORY_LABELS[category]}: ${WHEN_TEXT[choice]}?`,
        effect,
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
      <Sheet visible={review !== null} onClose={() => answer(false)} title={review?.title}>
        {review ? (
          <View style={styles.review}>
            <AppText variant="body">{review.effect}</AppText>
            <AppText variant="label" color="textMuted">
              Apps desta categoria ({membersSummary(members(review.category))})
            </AppText>
            <ScrollView style={styles.reviewList} nestedScrollEnabled>
              <CategoryMembersList members={members(review.category)} />
            </ScrollView>
            <UiButton label="Confirmar" fullWidth onPress={() => answer(true)} />
            <UiButton label="Cancelar" variant="ghost" fullWidth onPress={() => answer(false)} />
          </View>
        ) : null}
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.two },
  review: { gap: Spacing.three },
  reviewList: { maxHeight: 280 },
  name: { fontSize: 16, fontWeight: 600 },
  note: { fontSize: 13, lineHeight: 18 },
});
