import { describeTaskEvent } from './history';

describe('describeTaskEvent', () => {
  it('criada, apagada e tipo desconhecido', () => {
    expect(describeTaskEvent('created', '{"kind":"timed"}').title).toBe('Criada');
    expect(describeTaskEvent('deleted', null).title).toBe('Apagada');
    expect(describeTaskEvent('qualquer', null).title).toBe('Alteração');
  });

  it('concluída no prazo e com atraso', () => {
    expect(describeTaskEvent('done', '{"late":false}').title).toBe('Concluída');
    expect(describeTaskEvent('done', '{"late":true}').title).toBe('Concluída com atraso');
  });

  it('desfazer conta quando a dívida voltou', () => {
    expect(describeTaskEvent('uncompleted', '{"returnsDebt":true}').title).toContain(
      'dívida voltou',
    );
    expect(describeTaskEvent('uncompleted', '{"returnsDebt":false}').title).toBe(
      'Conclusão desfeita',
    );
  });

  it('edição de descrição e duração', () => {
    expect(describeTaskEvent('edited', '{"fields":["description"]}').title).toBe(
      'Descrição editada',
    );
    expect(describeTaskEvent('edited', '{"fields":["durationMin"]}').title).toBe('Duração mudou');
    expect(describeTaskEvent('edited', '{"fields":["description","durationMin"]}').title).toBe(
      'Descrição e duração editadas',
    );
    expect(describeTaskEvent('edited', '{"before":{"title":"a"}}').title).toContain('título');
  });

  it('reagendada devolve os dois instantes', () => {
    expect(describeTaskEvent('rescheduled', '{"from":10,"to":20}')).toEqual({
      title: 'Prazo reagendado',
      instants: [10, 20],
    });
  });

  it('meta quebrado não derruba', () => {
    expect(describeTaskEvent('done', '{quebrado').title).toBe('Concluída');
    expect(describeTaskEvent('rescheduled', '[1,2]').instants).toEqual([]);
  });
});
