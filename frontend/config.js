// The only place the frontend learns where the backend lives. Change the production value when deploying.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

export const config = {
  apiBaseUrl: isLocal ? 'http://localhost:3000' : 'https://CHANGE-ME.onrender.com',
};
