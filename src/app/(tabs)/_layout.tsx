import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { usePermissionPrompt } from '@/hooks/use-permission-prompt';

// Abas: Hoje, Em breve, Uso, Bloqueio e Navegar. Acertos e Ajustes são rotas
// empilhadas (src/app/acertos.tsx, ajustes.tsx), abertas pelo Navegar.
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

      <NativeTabs.Trigger name="em-breve">
        <NativeTabs.Trigger.Label>Em breve</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="event" sf="calendar.badge.clock" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="uso">
        <NativeTabs.Trigger.Label>Uso</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="bar_chart" sf="chart.bar" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="bloqueio">
        <NativeTabs.Trigger.Label>Bloqueio</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="block" sf="hand.raised" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="navegar">
        <NativeTabs.Trigger.Label>Navegar</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="menu" sf="line.3.horizontal" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
