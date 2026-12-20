import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { BottomTabInset, DisplayFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Rota aberta pelo botão +. Trocar aqui quando o painel '/criar' existir. */
const CREATE_ROUTE = '/criar';

/**
 * Botão + flutuante pra criar tarefa de qualquer aba. Fica no canto de baixo,
 * acima da barra de abas (BottomTabInset já considera a área segura).
 */
export function Fab() {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Criar tarefa"
      onPress={() => router.push(CREATE_ROUTE)}
      style={({ pressed }) => [
        styles.fab,
        { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Text style={[styles.plus, { color: theme.onPrimary }]}>+</Text>
    </Pressable>
  );
}

const SIZE = 56;

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: Spacing.three,
    bottom: BottomTabInset + Spacing.three,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  plus: {
    fontFamily: DisplayFont.bold,
    fontSize: 32,
    lineHeight: 36,
    includeFontPadding: false,
  },
});
