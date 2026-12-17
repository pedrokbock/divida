// Gerador de ids para as linhas do SQLite. Não precisa ser criptográfico:
// tempo em base 36 + aleatório evita colisão num app de um usuário só.
export function newId(): string {
  const time = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${time}-${rand}`;
}
