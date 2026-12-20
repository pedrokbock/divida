// Lista de apps por categoria (ADR 0015): mostra a categoria que vale em cada app,
// deixa corrigir à mão (vence a do Android) e voltar à do Android. Isentos nunca
// entram em trava por categoria, então não têm correção.
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoiceChips, type ChipOption } from '@/components/choice-chips';
import { Button } from '@/components/button';
import { DisplayFont, Spacing } from '@/constants/theme';
import {
  ALL_APP_CATEGORIES,
  CATEGORY_LABELS,
  categoryFromAndroid,
  type AppCategory,
} from '@/core/rules-engine';
import { useTheme } from '@/hooks/use-theme';

import { listAppsWithCategory, setManualCategory, useCategoryRows } from './categories';
import type { AppCategoryEntry } from './categories-mapping';

const CATEGORY_OPTIONS: ChipOption<AppCategory>[] = ALL_APP_CATEGORIES.map((c) => ({
  value: c,
  label: CATEGORY_LABELS[c],
}));

export function CategoryAppsModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const rows = useCategoryRows();
  const [entries, setEntries] = useState<AppCategoryEntry[] | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Relê ao abrir e quando uma correção muda a tabela.
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    listAppsWithCategory()
      .then((list) => alive && setEntries(list))
      .catch((e) => {
        console.warn('[categorias] falha ao listar os apps', e);
        if (alive) setEntries([]);
      });
    return () => {
      alive = false;
    };
  }, [visible, rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    return (entries ?? []).filter(
      (e) => q === '' || e.label.toLocaleLowerCase('pt-BR').includes(q),
    );
  }, [entries, query]);

  async function correct(packageName: string, category: AppCategory | null) {
    setBusy(true);
    try {
      const result = await setManualCategory(packageName, category);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Apps por categoria</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
            <Text style={[styles.close, { color: theme.primary }]}>Fechar</Text>
          </Pressable>
        </View>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          A categoria vem do Android. Se estiver errada, corrija aqui: a sua correção vale mais.
        </Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar pelo nome"
          placeholderTextColor={theme.textSecondary}
          autoCorrect={false}
          style={[
            styles.search,
            {
              color: theme.text,
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        />
        {entries === null ? (
          <ActivityIndicator style={styles.loading} color={theme.text} />
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(e) => e.packageName}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                {entries.length === 0
                  ? 'Não deu pra ler os apps instalados.'
                  : 'Nenhum app com esse nome.'}
              </Text>
            }
            renderItem={({ item }) => (
              <AppRow
                item={item}
                expanded={open === item.packageName}
                busy={busy}
                onToggle={() => setOpen(open === item.packageName ? null : item.packageName)}
                onCorrect={(c) => void correct(item.packageName, c)}
              />
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

function AppRow({
  item,
  expanded,
  busy,
  onToggle,
  onCorrect,
}: {
  item: AppCategoryEntry;
  expanded: boolean;
  busy: boolean;
  onToggle: () => void;
  onCorrect: (category: AppCategory | null) => void;
}) {
  const theme = useTheme();
  const uri = item.icon ? `data:image/png;base64,${item.icon}` : null;
  const androidName = categoryFromAndroid(item.androidCategory);
  const status = item.exempt
    ? 'isento: nunca bloqueia'
    : item.manualCategory
      ? `${CATEGORY_LABELS[item.category]} (corrigido por você)`
      : CATEGORY_LABELS[item.category];

  return (
    <View style={[styles.item, { borderColor: theme.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded, disabled: item.exempt }}
        disabled={item.exempt}
        onPress={onToggle}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
      >
        {uri ? (
          <Image source={{ uri }} style={styles.icon} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]} />
        )}
        <View style={styles.flex}>
          <Text style={[styles.label, { color: theme.text }]} numberOfLines={1}>
            {item.label}
          </Text>
          <Text
            style={[
              styles.status,
              { color: item.exempt ? theme.textSecondary : theme.textSecondary },
            ]}
          >
            {status}
          </Text>
        </View>
      </Pressable>
      {expanded && !item.exempt ? (
        <View style={styles.edit}>
          <ChoiceChips
            accessibilityLabel={`Categoria do ${item.label}`}
            options={CATEGORY_OPTIONS}
            value={item.category}
            onChange={(c) => !busy && onCorrect(c)}
          />
          {item.manualCategory !== null ? (
            <Button
              label={`Voltar à do Android${androidName ? ` (${CATEGORY_LABELS[androidName]})` : ''}`}
              variant="secondary"
              disabled={busy}
              onPress={() => onCorrect(null)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.four,
    paddingBottom: Spacing.two,
  },
  title: { fontSize: 22, fontFamily: DisplayFont.bold },
  close: { fontSize: 16, fontWeight: 600 },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  search: {
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.two,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
    fontSize: 16,
  },
  loading: { marginTop: Spacing.five },
  listContent: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.five },
  empty: { fontSize: 15, paddingVertical: Spacing.four },
  item: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56 },
  icon: { width: 36, height: 36, borderRadius: 9 },
  label: { fontSize: 16 },
  status: { fontSize: 13 },
  edit: { gap: Spacing.two, paddingBottom: Spacing.three },
});
