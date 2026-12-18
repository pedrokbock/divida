// Config plugin da variante de build.
// O módulo focus-guard declara o serviço de Accessibility no próprio manifesto.
// Na variante loja, este plugin põe no manifesto do app uma entrada com
// tools:node="remove": o Gradle, ao juntar os manifestos, tira o serviço do APK.
// Na variante pessoal, o plugin garante que essa entrada não existe (o prebuild
// sem --clean reaproveita o manifesto anterior, que podia ser da loja).
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const { resolveVariant } = require('./variant');

const ACCESSIBILITY_SERVICE =
  'dev.pedro.divida.focusguard.accessibility.ShortVideoAccessibilityService';

/** Aplica a variante ao manifesto do app (função pura, testada em Jest). */
function applyVariantToManifest(manifest, variant) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const others = (app.service ?? []).filter((s) => s.$?.['android:name'] !== ACCESSIBILITY_SERVICE);

  if (variant === 'loja') {
    AndroidConfig.Manifest.ensureToolsAvailable(manifest);
    others.push({ $: { 'android:name': ACCESSIBILITY_SERVICE, 'tools:node': 'remove' } });
  }

  if (others.length > 0) app.service = others;
  else delete app.service;
  return manifest;
}

function withDividaVariant(config, props = {}) {
  const variant = resolveVariant(props.variant);
  return withAndroidManifest(config, (cfg) => {
    cfg.modResults = applyVariantToManifest(cfg.modResults, variant);
    return cfg;
  });
}

module.exports = withDividaVariant;
module.exports.applyVariantToManifest = applyVariantToManifest;
module.exports.ACCESSIBILITY_SERVICE = ACCESSIBILITY_SERVICE;
