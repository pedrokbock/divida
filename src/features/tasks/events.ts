// Aviso de "as tarefas mudaram". Os casos de uso emitem depois de cada gravação;
// quem precisa reagir (snapshot do bloqueio, notificações) se inscreve.
// Mantém as frentes desacopladas: notificações não importam casos de uso e vice-versa.

type Listener = () => void | Promise<void>;

const listeners = new Set<Listener>();

export function subscribeTasksChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Chama todos os inscritos. Erro de um inscrito não impede os outros. */
export async function emitTasksChanged(): Promise<void> {
  await Promise.all(
    [...listeners].map(async (l) => {
      try {
        await l();
      } catch (e) {
        console.warn('[tasks] inscrito falhou', e);
      }
    }),
  );
}
