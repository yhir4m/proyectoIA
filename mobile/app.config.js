// Extiende app.json con valores sensibles tomados de variables de entorno.
//  - GOOGLE_MAPS_API_KEY: necesaria para el mapa en builds de Android (no en Expo Go)
//  - EAS_PROJECT_ID: necesario para obtener el token de notificaciones push
module.exports = ({ config }) => {
  const plugins = [...(config.plugins ?? [])];
  if (process.env.GOOGLE_MAPS_API_KEY) {
    plugins.push(['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY }]);
  }
  return {
    ...config,
    plugins,
    extra: {
      ...config.extra,
      eas: { ...(config.extra?.eas ?? {}), ...(process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : {}) },
    },
  };
};
