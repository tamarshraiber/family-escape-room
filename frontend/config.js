// The only place that knows where the backend lives. On your own computer the
// local server is used; anywhere else, the deployed one. Change the address here if it moves.
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

export const BACKEND_URL = LOCAL_HOSTS.includes(location.hostname)
  ? 'http://localhost:3000'
  : 'https://family-escape-room.onrender.com';
