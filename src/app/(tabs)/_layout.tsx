import { NativeTabs } from 'expo-router/native-tabs';

import { ICONS, type IconName } from '@/components/ui/icon-map';
import { TypeScale } from '@/constants/theme';
import { usePermissionPrompt } from '@/hooks/use-permission-prompt';
import { useTheme } from '@/hooks/use-theme';

/** Uma aba: pasta da rota, rótulo e ícone semântico (src/components/ui/icon-map.ts). */
const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Hoje', icon: 'today' },
  { name: 'em-breve', label: 'Em breve', icon: 'upcoming' },
  { name: 'uso', label: 'Uso', icon: 'usage' },
  { name: 'bloqueio', label: 'Bloqueio', icon: 'shield' },
  { name: 'navegar', label: 'Navegar', icon: 'menu-nav' },
];

// Abas: Hoje, Em breve, Uso, Bloqueio e Navegar. Acertos e Ajustes são rotas
// empilhadas (src/app/acertos.tsx, ajustes.tsx), abertas pelo Navegar.
//
// Visual (Grafite 2): barra em `surface`; aba ativa com pílula `primarySoft` (o
// indicador do Material 3 no Android) e ícone/rótulo em `primaryInk`; inativas em
// `textMuted`. A pílula é desenhada pelo sistema, então não anima como a nossa.
export default function TabsLayout() {
  const theme = useTheme();
  // Faltando permissão, o assistente abre sozinho uma vez por abertura do app.
  usePermissionPrompt();

  return (
    <NativeTabs
      backgroundColor={theme.surface}
      indicatorColor={theme.primarySoft}
      rippleColor={theme.primarySoft}
      iconColor={{ default: theme.textMuted, selected: theme.primaryInk }}
      labelStyle={{
        default: { color: theme.textMuted, fontFamily: TypeScale.micro.fontFamily, fontSize: 12 },
        selected: { color: theme.primaryInk, fontFamily: TypeScale.micro.fontFamily, fontSize: 12 },
      }}
    >
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon md={ICONS[tab.icon].android} sf={ICONS[tab.icon].ios} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
