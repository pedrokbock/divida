import { parseUsageRules, serializeUsageRules } from './mapping';

const INSTA = 'com.instagram.android';
const WHATS = 'com.whatsapp';

describe('parseUsageRules', () => {
  it('sem valor gravado é lista vazia, sem erro', () => {
    expect(parseUsageRules(null)).toEqual({ rules: [] });
  });

  it('ida e volta mantém as regras, em ordem de pacote', () => {
    const text = serializeUsageRules([
      { packageName: WHATS, label: 'WhatsApp', scope: 'app' },
      { packageName: INSTA, label: 'Instagram', scope: 'short_video' },
    ]);
    expect(parseUsageRules(text).rules.map((r) => r.packageName)).toEqual([INSTA, WHATS]);
  });

  it('JSON corrompido ou regra inválida não bloqueia nada e diz o motivo', () => {
    expect(parseUsageRules('{oops')).toEqual({ rules: [], error: 'JSON inválido' });
    expect(parseUsageRules('[{"packageName":"x"}]').error).toBe('formato inválido');
    const bad = parseUsageRules(
      serializeUsageRules([{ packageName: WHATS, label: 'WhatsApp', scope: 'short_video' }]),
    );
    expect(bad.rules).toEqual([]);
    expect(bad.error).toBeDefined();
  });
});
