import { MIC_DIALOG, shouldResumeDictation } from './mic-permission';

describe('shouldResumeDictation', () => {
  it('retoma só quando foi às configurações e liberou', () => {
    expect(shouldResumeDictation(true, true)).toBe(true);
    expect(shouldResumeDictation(true, false)).toBe(false);
    expect(shouldResumeDictation(false, true)).toBe(false);
    expect(shouldResumeDictation(false, false)).toBe(false);
  });
});

describe('MIC_DIALOG', () => {
  it('tem o botão de abrir a permissão', () => {
    expect(MIC_DIALOG.open).toBe('Abrir permissão');
  });
});
