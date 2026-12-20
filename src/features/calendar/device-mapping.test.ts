import { mapDeviceEvents, readableCalendars } from './device-mapping';

const at = (h: number, m = 0) => new Date(2026, 11, 20, h, m).getTime();

describe('mapDeviceEvents', () => {
  it('converte datas em texto e Date e ordena por início', () => {
    const events = mapDeviceEvents([
      { id: '2', title: 'Tarde', startDate: new Date(at(15)), endDate: new Date(at(16)) },
      {
        id: '1',
        title: '[foco] Estudar',
        startDate: new Date(at(9)).toISOString(),
        endDate: new Date(at(11)).toISOString(),
      },
    ]);
    expect(events).toEqual([
      { id: `1@${at(9)}`, title: '[foco] Estudar', start: at(9), end: at(11), allDay: false },
      { id: `2@${at(15)}`, title: 'Tarde', start: at(15), end: at(16), allDay: false },
    ]);
  });

  it('separa as repetições de um evento recorrente pelo início', () => {
    const events = mapDeviceEvents([
      { id: '7', title: 'Aula', startDate: new Date(at(8)), endDate: new Date(at(9)) },
      { id: '7', title: 'Aula', startDate: new Date(at(18)), endDate: new Date(at(19)) },
      { id: '7', title: 'Aula', startDate: new Date(at(8)), endDate: new Date(at(9)) },
    ]);
    expect(events.map((e) => e.id)).toEqual([`7@${at(8)}`, `7@${at(18)}`]);
  });

  it('descarta cancelados, datas inválidas e fim antes do início', () => {
    const events = mapDeviceEvents([
      {
        id: 'a',
        title: 'x',
        startDate: new Date(at(8)),
        endDate: new Date(at(9)),
        status: 'canceled',
      },
      { id: 'b', title: 'x', startDate: 'lixo', endDate: new Date(at(9)) },
      { id: 'c', title: 'x', startDate: new Date(at(9)), endDate: new Date(at(9)) },
    ]);
    expect(events).toEqual([]);
  });

  it('dá nome a evento sem título e marca dia inteiro', () => {
    const [e] = mapDeviceEvents([
      { id: 'd', title: '  ', startDate: new Date(at(0)), endDate: new Date(at(23)), allDay: true },
    ]);
    expect(e).toMatchObject({ title: '(sem título)', allDay: true });
  });
});

describe('calendário próprio', () => {
  const cals = [
    { id: '1', title: 'Pessoal', ownerAccount: 'pedro@gmail.com' },
    { id: '2', title: 'Dívida', ownerAccount: 'divida' },
    { id: '3', title: 'Dívida (cópia)', ownerAccount: null },
    { id: '4', title: 'Escondido', isVisible: false },
  ];

  it('não lê o Dívida, pelo id guardado nem pela conta local', () => {
    expect(readableCalendars(cals, '3').map((c) => c.id)).toEqual(['1']);
    expect(readableCalendars(cals, null).map((c) => c.id)).toEqual(['1', '3']);
  });
});
