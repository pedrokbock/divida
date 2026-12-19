// Config dinâmica: parte do app.json e acrescenta a variante de build.
// Variante pela variável de ambiente DIVIDA_VARIANT (pessoal | loja); sem ela, pessoal.
// Detalhes em docs/variantes.md e docs/adr/0008-variante-loja-sem-accessibility.md.
const { resolveVariant } = require('./plugins/variant');

module.exports = ({ config }) => {
  const variant = resolveVariant(process.env.DIVIDA_VARIANT);
  return {
    ...config,
    extra: { ...config.extra, variant },
    plugins: [...(config.plugins ?? []), ['./plugins/with-divida-variant', { variant }]],
  };
};
