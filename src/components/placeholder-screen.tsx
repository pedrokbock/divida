import { StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Tela de aba ainda sem conteúdo: título, descrição do que vem e aviso honesto. */
export function PlaceholderScreen({ title, description }: { title: string; description: string }) {
  const theme = useTheme();
  return (
    <Screen tab>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {title}
        </Text>
      </View>
      <EmptyState title="Em construção" message={description} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  title: { fontFamily: DisplayFont.bold, fontSize: 28 },
});
