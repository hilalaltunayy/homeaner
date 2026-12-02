// app.json'a dinamik eklemeler. Sentry eklentisi (kaynak haritası yükleme) yalnızca derleme sırasında
// SENTRY_AUTH_TOKEN verilmişse eklenir; böylece anahtar yokken derleme bozulmaz.
module.exports = ({ config }) => {
  const plugins = [...(config.plugins ?? [])];
  if (process.env.SENTRY_AUTH_TOKEN) {
    plugins.push(['@sentry/react-native/expo', { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT }]);
  }
  return { ...config, plugins };
};
