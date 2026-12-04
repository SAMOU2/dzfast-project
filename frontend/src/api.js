import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api' });

// Compteur des requêtes API en cours : utilisé uniquement par le loader de navigation.
let pendingApiRequests = 0;
export const getPendingApiRequests = () => pendingApiRequests;

function finishTrackedRequest(config) {
  if (config?.__dzfastTracked) {
    config.__dzfastTracked = false;
    pendingApiRequests = Math.max(0, pendingApiRequests - 1);
  }
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('dzfast_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.__dzfastTracked = true;
  pendingApiRequests += 1;
  return config;
});

api.interceptors.response.use(
  (response) => {
    finishTrackedRequest(response.config);
    return response;
  },
  (error) => {
    finishTrackedRequest(error.config);
    return Promise.reject(error);
  }
);

export function apiError(error) {
  return error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'Une erreur est survenue.';
}
export function imageSrc(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}
export const money = (value) => `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 }).format(Number(value || 0))} DZD`;
