import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

// Abas: Hoje, Vergonha, Contrato, Ajustes.
// Ícones: Material Symbols no Android (`md`, desenhados pelo expo-symbols a partir
// da fonte que vem no pacote JS) e SF Symbols no iOS (`sf`).
export default function TabsLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Hoje</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="today" sf="calendar" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="vergonha">
        <NativeTabs.Trigger.Label>Vergonha</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="sentiment_dissatisfied" sf="face.dashed" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="contrato">
        <NativeTabs.Trigger.Label>Contrato</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="handshake" sf="signature" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="ajustes">
        <NativeTabs.Trigger.Label>Ajustes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="settings" sf="gearshape" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
