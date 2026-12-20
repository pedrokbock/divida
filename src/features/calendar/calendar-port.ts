// Porta da agenda (PROJETO.md, seção 4.6; FASES.md, fases 6 e 7). Lê os eventos e
// escreve as tarefas num calendário próprio (ADR 0016).
// Mesmo padrão do SyncPort (src/sync): o app fala só com a interface. Há o
// NoopCalendar (padrão, sem agenda), o FakeCalendar (testes e dev) e o
// DeviceCalendar (agenda do Android, em device-calendar.ts). A escolha fica em
// port.ts (ADR 0012).

/** Evento da agenda já normalizado (instantes em epoch ms). */
export interface CalendarEvent {
  /** Id estável do evento (na agenda do Android, id do evento + início da repetição). */
  id: string;
  title: string;
  /** Início, inclusivo. */
  start: number;
  /** Fim, exclusivo. */
  end: number;
  /** Evento de dia inteiro (nunca vale como foco). */
  allDay: boolean;
}

/** O que vai num evento escrito pelo app (uma tarefa com prazo). */
export interface WrittenEventSpec {
  title: string;
  /** Início, em epoch ms. */
  start: number;
  /** Fim, em epoch ms. */
  end: number;
  notes?: string;
}

export interface CalendarPort {
  /** Há agenda conectada? Com false, a tela nem mostra a seção. */
  readonly connected: boolean;
  /**
   * Eventos que se sobrepõem a [from, to), por início. Pode rejeitar (sem rede,
   * token vencido): quem chama mantém o cache anterior.
   */
  listEvents(from: number, to: number): Promise<CalendarEvent[]>;

  /**
   * Dá pra escrever? Só escreve no calendário "Dívida", que o app cria; nunca
   * nos calendários do usuário. Sem escrita, os três métodos abaixo rejeitam.
   */
  readonly writable: boolean;
  /** Cria o evento (e o calendário "Dívida", se ainda não existe). Devolve o id. */
  createEvent(spec: WrittenEventSpec): Promise<string>;
  /** Atualiza o evento. false se ele não existe mais (quem chama cria outro). */
  updateEvent(id: string, spec: WrittenEventSpec): Promise<boolean>;
  /** Apaga o evento. Evento que já não existe não é erro. */
  deleteEvent(id: string): Promise<void>;
}

/** Padrão: sem agenda conectada, nenhum evento. */
export class NoopCalendar implements CalendarPort {
  readonly connected = false;

  async listEvents(_from: number, _to: number): Promise<CalendarEvent[]> {
    return [];
  }

  readonly writable = false;

  async createEvent(_spec: WrittenEventSpec): Promise<string> {
    throw new Error('Sem agenda pra escrever.');
  }

  async updateEvent(_id: string, _spec: WrittenEventSpec): Promise<boolean> {
    throw new Error('Sem agenda pra escrever.');
  }

  async deleteEvent(_id: string): Promise<void> {
    throw new Error('Sem agenda pra escrever.');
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

  readonly writable = true;
  /** Eventos escritos pelo app (o calendário "Dívida" de mentira), por id. */
  readonly written = new Map<string, WrittenEventSpec>();
  /** Se definido, a próxima escrita rejeita com este erro (simula permissão perdida). */
  failWriteNext: Error | null = null;
  /** Escritas feitas, na ordem (pra conferir idempotência nos testes). */
  readonly writeLog: string[] = [];
  private nextId = 1;

  private checkWrite(): void {
    if (this.failWriteNext) {
      const error = this.failWriteNext;
      this.failWriteNext = null;
      throw error;
    }
  }

  async createEvent(spec: WrittenEventSpec): Promise<string> {
    this.checkWrite();
    const id = `w${this.nextId++}`;
    this.written.set(id, spec);
    this.writeLog.push(`create ${id}`);
    return id;
  }

  async updateEvent(id: string, spec: WrittenEventSpec): Promise<boolean> {
    this.checkWrite();
    if (!this.written.has(id)) return false;
    this.written.set(id, spec);
    this.writeLog.push(`update ${id}`);
    return true;
  }

  async deleteEvent(id: string): Promise<void> {
    this.checkWrite();
    this.written.delete(id);
    this.writeLog.push(`delete ${id}`);
  }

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
