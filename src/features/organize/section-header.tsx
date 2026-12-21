// Cabeçalho de seção recolhível: seta, nome, contador e menu ⋮ próprio.
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function SectionHeader({
  title,
  count,
  collapsed,
  onToggle,
  onMenu,
  onAdd,
  addLabel,
  color,
}: {
  title: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  /** Sem ele, não mostra o ⋮. */
  onMenu?: () => void;
  /** Botão "+" ao lado do ⋮ (ex.: novo projeto). */
  onAdd?: () => void;
  addLabel?: string;
  /** Bolinha colorida antes do nome (projeto). */
  color?: string;
}) {
  const theme = useTheme();
  const empty = count === 0;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count === 1 ? '1 tarefa' : `${count} tarefas`}`}
        accessibilityHint={collapsed ? 'Toque para expandir' : 'Toque para recolher'}
        accessibilityState={{ expanded: !collapsed }}
        onPress={onToggle}
        style={styles.main}
      >
        <View style={{ transform: [{ rotate: collapsed ? '-90deg' : '0deg' }] }}>
          <Icon name="chevron-down" size={20} color={theme.textMuted} />
        </View>
        {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
        <AppText variant="titleS" color={empty ? 'textMuted' : 'text'} numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {count}
        </AppText>
      </Pressable>
      {onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addLabel ?? `Adicionar em ${title}`}
          onPress={onAdd}
          style={styles.menu}
        >
          <Icon name="plus" size={22} color={theme.textMuted} />
        </Pressable>
      ) : null}
      {onMenu ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mais opções de ${title}`}
          onPress={onMenu}
          style={styles.menu}
        >
          <Icon name="more" size={22} color={theme.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.s2, minHeight: 48 },
  menu: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
