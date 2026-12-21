import { getDebtDraft, setDebtDraft } from './debt-draft';

describe('rascunho da lista da dívida', () => {
  it('guarda o que foi marcado até assinar e limpa depois', () => {
    expect(getDebtDraft()).toBeNull();
    const rules = [
      {
        packageName: 'com.kwai.video',
        label: 'Kwai',
        scope: 'app' as const,
        when: 'debt' as const,
      },
    ];
    setDebtDraft(rules);
    expect(getDebtDraft()).toEqual(rules);
    setDebtDraft(null);
    expect(getDebtDraft()).toBeNull();
  });
});
