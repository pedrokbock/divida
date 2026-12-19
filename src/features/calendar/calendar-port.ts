// Porta da agenda (PROJETO.md, seção 4.6; FASES.md, fase 7). Só leitura.
// Mesmo padrão do SyncPort (src/sync): o app fala só com a interface. Hoje há o
// NoopCalendar (padrão, sem agenda) e o FakeCalendar (testes e dev). A
// implementação do Google entra depois do spike de OAuth
// (docs/spikes/7-google-agenda.md), trocando só a instância em index.ts.

/** Evento da agenda já normalizado (instantes em epoch ms). */
export interface CalendarEvent {
  /** Id estável do evento (no Google, o id da instância, já com a recorrência expandida). */
  id: string;
  title: string;
  /** Início, inclusivo. */
  start: number;
  /** Fim, exclusivo. */
  end: number;
  /** Evento de dia inteiro (nunca vale como foco). */
  allDay: boolean;
}

export interface CalendarPort {
  /** Há agenda conectada? Com false, a tela nem mostra a seção. */
  readonly connected: boolean;
  /**
   * Eventos que se sobrepõem a [from, to), por início. Pode rejeitar (sem rede,
   * token vencido): quem chama mantém o cache anterior.
   */
  listEvents(from: number, to: number): Promise<CalendarEvent[]>;
}

/** Padrão: sem agenda conectada, nenhum evento. */
export class NoopCalendar implements CalendarPort {
  readonly connected = false;

  async listEvents(_from: number, _to: number): Promise<CalendarEvent[]> {
    return [];
  }
}

/** Agenda em memória, pra testes e pra testar a tela no aparelho sem Google. */
export class FakeCalendar implements CalendarPort {
  readonly connected = true;
  private events: CalendarEvent[];
  /** Se definido, a próxima chamada rejeita com este erro (simula falha de rede). */
  failNext: Error | null = null;
  /** Janelas pedidas, na ordem (pra conferir nos testes). */
  readonly calls: { from: number; to: number }[] = [];

  constructor(events: CalendarEvent[] = []) {
    this.events = [...events];
  }

  setEvents(events: CalendarEvent[]): void {
    this.events = [...events];
  }

  async listEvents(from: number, to: number): Promise<CalendarEvent[]> {
    this.calls.push({ from, to });
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
    return this.events
      .filter((e) => e.start < to && e.end > from)
      .sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
}

/**
 * Agenda de demonstração pro dev (EXPO_PUBLIC_FAKE_CALENDAR=1): um evento de foco
 * agora, outro mais tarde e uma reunião comum, relativos ao instante dado.
 */
export function demoCalendar(now: number): FakeCalendar {
  const HOUR = 60 * 60 * 1000;
  const hour = now - (now % (15 * 60 * 1000));
  return new FakeCalendar([
    {
      id: 'demo-1',
      title: '[foco] Estudar',
      start: hour - HOUR / 2,
      end: hour + HOUR,
      allDay: false,
    },
    { id: 'demo-2', title: 'Reunião', start: hour + 2 * HOUR, end: hour + 3 * HOUR, allDay: false },
    {
      id: 'demo-3',
      title: '[Foco] Escrever',
      start: hour + 4 * HOUR,
      end: hour + 5 * HOUR,
      allDay: false,
    },
  ]);
}
