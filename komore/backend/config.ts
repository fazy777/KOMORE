
const PUBLIC_URL = 'https://skipping-unveiled-smashing.ngrok-free.dev';


export const API_URL = __DEV__
  ? 'http://localhost:5000/api'
  : `${PUBLIC_URL}/api`;