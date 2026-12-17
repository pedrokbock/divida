import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { getDeviceInfoSafe } from '@/features/guard/device-info';

export default function HomeScreen() {
  const result = getDeviceInfoSafe();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="title" style={styles.title}>
          Dívida
        </ThemedText>
        <ThemedText type="small">Fase 1: teste do módulo nativo focus-guard</ThemedText>

        <ThemedView type="backgroundElement" style={styles.card}>
          {result.ok ? (
            <>
              <ThemedText>Fabricante: {result.info.manufacturer}</ThemedText>
              <ThemedText>Modelo: {result.info.model}</ThemedText>
              <ThemedText>
                Android {result.info.release} (API {result.info.sdk})
              </ThemedText>
            </>
          ) : (
            <ThemedText>Módulo nativo indisponível: {result.error}</ThemedText>
          )}
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  title: {
    textAlign: 'center',
  },
  card: {
    gap: Spacing.two,
    alignSelf: 'stretch',
    padding: Spacing.four,
    borderRadius: Spacing.four,
  },
});
