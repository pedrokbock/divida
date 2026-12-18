const { resolveVariant } = require('./variant');
const { applyVariantToManifest, ACCESSIBILITY_SERVICE } = require('./with-divida-variant');

function baseManifest() {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [{ $: { 'android:name': '.MainActivity' } }],
        },
      ],
    },
  };
}

function services(manifest) {
  return manifest.manifest.application[0].service ?? [];
}

describe('resolveVariant', () => {
  it('sem valor vira pessoal', () => {
    expect(resolveVariant(undefined)).toBe('pessoal');
    expect(resolveVariant('')).toBe('pessoal');
    expect(resolveVariant('  ')).toBe('pessoal');
  });

  it('aceita pessoal e loja, sem diferenciar maiúsculas', () => {
    expect(resolveVariant('loja')).toBe('loja');
    expect(resolveVariant(' LOJA ')).toBe('loja');
    expect(resolveVariant('pessoal')).toBe('pessoal');
  });

  it('valor desconhecido é erro', () => {
    expect(() => resolveVariant('play')).toThrow(/DIVIDA_VARIANT/);
  });
});

describe('applyVariantToManifest', () => {
  it('loja: remove o serviço de Accessibility com tools:node e declara o namespace tools', () => {
    const m = applyVariantToManifest(baseManifest(), 'loja');
    expect(services(m)).toEqual([
      { $: { 'android:name': ACCESSIBILITY_SERVICE, 'tools:node': 'remove' } },
    ]);
    expect(m.manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools');
  });

  it('loja duas vezes não duplica a entrada', () => {
    const m = applyVariantToManifest(applyVariantToManifest(baseManifest(), 'loja'), 'loja');
    expect(services(m)).toHaveLength(1);
  });

  it('pessoal: não mexe no serviço (fica o do manifesto do módulo)', () => {
    const m = applyVariantToManifest(baseManifest(), 'pessoal');
    expect(services(m)).toEqual([]);
  });

  it('pessoal depois de loja (prebuild sem --clean) tira a remoção', () => {
    const m = applyVariantToManifest(applyVariantToManifest(baseManifest(), 'loja'), 'pessoal');
    expect(services(m)).toEqual([]);
  });

  it('preserva outros serviços do app', () => {
    const start = baseManifest();
    start.manifest.application[0].service = [{ $: { 'android:name': '.Outro' } }];
    const m = applyVariantToManifest(start, 'loja');
    expect(services(m).map((s) => s.$['android:name'])).toEqual(['.Outro', ACCESSIBILITY_SERVICE]);
    const back = applyVariantToManifest(m, 'pessoal');
    expect(services(back).map((s) => s.$['android:name'])).toEqual(['.Outro']);
  });
});
