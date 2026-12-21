import { Redirect, useLocalSearchParams } from 'expo-router';

// Porta antiga de criação ("Mais opções"). A criação agora tem uma só porta: a folha
// de /criar. Quem ainda abre esta rota cai lá, levando o que vier nos parâmetros.
export default function NewTaskScreen() {
  const params = useLocalSearchParams<{ projectId?: string; sectionId?: string; text?: string }>();
  return <Redirect href={{ pathname: '/criar', params }} />;
}
