module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Embute o conteúdo dos .sql do Drizzle como string no bundle.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
