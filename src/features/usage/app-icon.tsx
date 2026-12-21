// Ícone do app na lista: o PNG do Android, ou a inicial num quadrado se não houver.
import { Image, StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { AppText } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

import { initialOf } from './usage-view';

export function AppIcon({
  uri,
  label,
  size = 40,
}: {
  uri: string | null;
  label: string;
  size?: number;
}) {
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: Radius.sm };
  if (uri) {
    return <Image source={{ uri }} accessibilityIgnoresInvertColors style={box} />;
  }
  return (
    <View style={[styles.fallback, box, { backgroundColor: theme.surfaceActive }]}>
      <AppText variant="bodyStrong" color="textMuted">
        {initialOf(label)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
});
