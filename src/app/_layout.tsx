import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { useFonts } from 'expo-font';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { DarkTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Colors, DisplayFont } from '@/constants/theme';
import { db } from '@/data/db';
import { useAppBootstrap } from '@/features/bootstrap';
import { useOnboardingRedirect } from '@/features/onboarding';
import migrations from '../../drizzle/migrations';

SplashScreen.preventAutoHideAsync();

// Direção visual A (Grafite): o app é sempre escuro. Cabeçalhos e fundo das
// telas da pilha seguem a paleta.
const palette = Colors.dark;
const navTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.primary,
    background: palette.background,
    card: palette.background,
    text: palette.text,
    border: palette.border,
    notification: palette.danger,
  },
};

/** Tempo máximo esperando as fontes: passou disso, segue com a fonte do sistema. */
const FONT_TIMEOUT_MS = 2500;

// Raiz: pilha de telas. As abas ficam em (tabs)/_layout.tsx; criar tarefa,
// detalhe e permissões abrem por cima das abas.
export default function RootLayout() {
  // Aplica as migrações pendentes do SQLite antes de mostrar o app.
  const { success, error } = useMigrations(db, migrations);
  // Inter (texto) e Space Grotesk (números grandes e marca). O splash continua
  // visível enquanto carrega (preventAutoHideAsync acima), mas falha ou demora não
  // travam o app: depois de FONT_TIMEOUT_MS segue com a fonte do sistema.
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const [fontsTimedOut, setFontsTimedOut] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setFontsTimedOut(true), FONT_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, []);

  if (error) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          padding: 24,
          backgroundColor: palette.background,
        }}
      >
        <Text style={{ color: palette.text }}>Erro ao preparar o banco local: {error.message}</Text>
      </View>
    );
  }

  // Nada consulta o banco antes das migrações terminarem.
  if (!success || (!fontsLoaded && !fontError && !fontsTimedOut)) return null;

  return (
    <ThemeProvider value={navTheme}>
      <AnimatedSplashOverlay />
      <AppStack />
    </ThemeProvider>
  );
}

function AppStack() {
  // Snapshot do bloqueio, eventos nativos e notificações (só depois das migrações).
  useAppBootstrap();
  // Primeiro uso: abre o onboarding uma vez (marca em settings).
  useOnboardingRedirect();

  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { fontFamily: DisplayFont.semibold },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="criar"
        options={{
          presentation: 'transparentModal',
          animation: 'fade',
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen
        name="onboarding"
        options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }}
      />
      <Stack.Screen name="tarefa/nova" options={{ title: 'Nova tarefa', presentation: 'modal' }} />
      <Stack.Screen name="tarefa/[id]" options={{ title: 'Tarefa' }} />
      <Stack.Screen name="resolver/[id]" options={{ title: 'Resolver dívida' }} />
      <Stack.Screen name="projeto/novo" options={{ title: 'Projeto' }} />
      <Stack.Screen name="projeto/[id]" options={{ title: 'Projeto' }} />
      <Stack.Screen name="etiqueta/[id]" options={{ title: 'Etiqueta' }} />
      <Stack.Screen name="etiquetas" options={{ title: 'Etiquetas' }} />
      <Stack.Screen name="prioridade/[p]" options={{ title: 'Prioridade' }} />
      <Stack.Screen name="acertos" options={{ title: 'Acertos de contas' }} />
      <Stack.Screen name="ajustes" options={{ title: 'Ajustes' }} />
      <Stack.Screen name="manha" options={{ title: 'Planejar o dia' }} />
      <Stack.Screen name="rotinas" options={{ title: 'Rotinas' }} />
      <Stack.Screen name="permissoes" options={{ title: 'Permissões' }} />
      <Stack.Screen name="saude" options={{ title: 'Saúde do bloqueio' }} />
      <Stack.Screen name="diagnostico" options={{ title: 'Diagnóstico do bloqueio' }} />
      <Stack.Screen name="apagar-dados" options={{ title: 'Apagar dados' }} />
    </Stack>
  );
}
