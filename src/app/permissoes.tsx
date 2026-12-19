import { Redirect } from 'expo-router';

// As permissões viraram o passo a passo da tela "Saúde do bloqueio". Esta rota
// fica só pra os links antigos (tela inicial, contrato) continuarem funcionando.
export default function PermissionsRedirect() {
  return <Redirect href="/saude" />;
}
