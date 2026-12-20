// Seletor de app pra pôr no controle: lista os apps da gaveta, com busca.
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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

import type { InstalledApp } from 'focus-guard';

import { DisplayFont, Spacing } from '@/constants/theme';
import { isProtectedPackage } from '@/core/rules-engine';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';

import { iconUri } from './use-installed-apps';

export function AppPicker({
  visible,
  apps,
  loading,
  exclude,
  onPick,
  onClose,
}: {
  visible: boolean;
  apps: InstalledApp[];
  loading: boolean;
  /** Pacotes que já estão no controle. */
  exclude: readonly string[];
  onPick: (app: InstalledApp) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    return apps.filter(
      (a) =>
        !exclude.includes(a.package) &&
        !isProtectedPackage(a.package) &&
        (q === '' || a.label.toLocaleLowerCase('pt-BR').includes(q)),
    );
  }, [apps, exclude, query]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Escolher app</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
            <Text style={[styles.close, { color: theme.primary }]}>Fechar</Text>
          </Pressable>
        </View>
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
        {variantFeatures.contentTargets ? (
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            Instagram e YouTube podem ter só os Reels ou os Shorts bloqueados. Os outros apps são
            bloqueados inteiros.
          </Text>
        ) : null}
        {loading ? (
          <ActivityIndicator style={styles.loading} color={theme.text} />
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(a) => a.package}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                {apps.length === 0
                  ? 'Não deu pra ler os apps instalados. Confira se o app foi instalado de novo depois da atualização.'
                  : 'Nenhum app com esse nome.'}
              </Text>
            }
            renderItem={({ item }) => {
              const uri = iconUri(item);
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setQuery('');
                    onPick(item);
                  }}
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
                >
                  {uri ? (
                    <Image source={{ uri }} style={styles.icon} />
                  ) : (
                    <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]} />
                  )}
                  <Text style={[styles.label, { color: theme.text }]} numberOfLines={1}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            }}
          />
        )}
      </SafeAreaView>
    </Modal>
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
  search: {
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.two,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
    fontSize: 16,
  },
  hint: { marginHorizontal: Spacing.four, marginBottom: Spacing.two, fontSize: 13, lineHeight: 18 },
  loading: { marginTop: Spacing.five },
  listContent: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.five },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56 },
  icon: { width: 36, height: 36, borderRadius: 8 },
  label: { flex: 1, fontSize: 16 },
  empty: { marginTop: Spacing.four, fontSize: 15, textAlign: 'center' },
});
