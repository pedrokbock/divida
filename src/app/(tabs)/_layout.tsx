import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { usePermissionPrompt } from '@/hooks/use-permission-prompt';

// Abas: Hoje, Acertos, Controle (de uso, com o contrato), Ajustes.
// Ícones: Material Symbols no Android (`md`, desenhados pelo expo-symbols a partir
// da fonte que vem no pacote JS) e SF Symbols no iOS (`sf`).
export default function TabsLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  // Faltando permissão, o assistente abre sozinho uma vez por abertura do app.
  usePermissionPrompt();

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

      <NativeTabs.Trigger name="acertos">
        <NativeTabs.Trigger.Label>Acertos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="sentiment_dissatisfied" sf="face.dashed" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="controle">
        <NativeTabs.Trigger.Label>Controle</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="block" sf="hand.raised" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="ajustes">
        <NativeTabs.Trigger.Label>Ajustes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="settings" sf="gearshape" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
