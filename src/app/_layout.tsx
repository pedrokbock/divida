import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Text, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { db } from '@/data/db';
import { useAppBootstrap } from '@/features/bootstrap';
import migrations from '../../drizzle/migrations';

SplashScreen.preventAutoHideAsync();

// Raiz: pilha de telas. As abas ficam em (tabs)/_layout.tsx; criar tarefa,
// detalhe e permissões abrem por cima das abas.
export default function RootLayout() {
  const colorScheme = useColorScheme();
  // Aplica as migrações pendentes do SQLite antes de mostrar o app.
  const { success, error } = useMigrations(db, migrations);

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Text>Erro ao preparar o banco local: {error.message}</Text>
      </View>
    );
  }

  // Nada consulta o banco antes das migrações terminarem.
  if (!success) return null;

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppStack />
    </ThemeProvider>
  );
}

function AppStack() {
  // Snapshot do bloqueio, eventos nativos e notificações (só depois das migrações).
  useAppBootstrap();

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="tarefa/nova" options={{ title: 'Nova tarefa', presentation: 'modal' }} />
      <Stack.Screen name="tarefa/[id]" options={{ title: 'Tarefa' }} />
      <Stack.Screen name="permissoes" options={{ title: 'Permissões' }} />
      <Stack.Screen name="saude" options={{ title: 'Saúde do bloqueio' }} />
      <Stack.Screen name="diagnostico" options={{ title: 'Diagnóstico do bloqueio' }} />
      <Stack.Screen name="apagar-dados" options={{ title: 'Apagar dados' }} />
    </Stack>
  );
}
