import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api' });

const ACCESS_KEY = 'dzfast_admin_token';
const REFRESH_KEY = 'dzfast_admin_refresh_token';
const PROFILE_KEY = 'dzfast_admin_profile';

export const getAccessToken = () => localStorage.getItem(ACCESS_KEY) || '';
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY) || '';
export const hasAdminSession = () => Boolean(getAccessToken() || getRefreshToken());

export function saveAuthSession(session) {
  if (session?.token) localStorage.setItem(ACCESS_KEY, session.token);
  if (session?.refresh_token) localStorage.setItem(REFRESH_KEY, session.refresh_token);
  if (session?.admin) localStorage.setItem(PROFILE_KEY, JSON.stringify(session.admin));
}

export function clearAuthSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(PROFILE_KEY);
}

// Compteur des requêtes API en cours : utilisé par le squelette de contenu admin.
let pendingApiRequests = 0;
let startedApiRequests = 0;
export const getPendingApiRequests = () => pendingApiRequests;
export const getStartedApiRequests = () => startedApiRequests;

function finishTrackedRequest(config) {
  if (config?.__dzfastTracked) {
    config.__dzfastTracked = false;
    pendingApiRequests = Math.max(0, pendingApiRequests - 1);
  }
}

let refreshPromise = null;
let sessionListeners = { onRefreshed: null, onExpired: null };
export function setSessionListeners(listeners = {}) {
  sessionListeners = { ...sessionListeners, ...listeners };
}

// Un seul appel /auth/refresh partagé si plusieurs requêtes reçoivent 401 simultanément.
function refreshSession() {
  if (!refreshPromise) {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return Promise.reject(new Error('Aucun jeton de rafraîchissement.'));
    pendingApiRequests += 1;
    const baseURL = String(api.defaults.baseURL || '').replace(/\/$/, '');
    refreshPromise = axios.post(`${baseURL}/admin/auth/refresh`, { refresh_token: refreshToken })
      .then(({ data }) => {
        saveAuthSession(data);
        sessionListeners.onRefreshed?.(data);
        return data.token;
      })
      .catch(error => {
        clearAuthSession();
        sessionListeners.onExpired?.();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
        pendingApiRequests = Math.max(0, pendingApiRequests - 1);
      });
  }
  return refreshPromise;
}

const AUTH_PUBLIC_ENDPOINTS = ['/admin/auth/login', '/admin/auth/refresh', '/admin/auth/logout'];

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.__dzfastTracked = true;
  pendingApiRequests += 1;
  startedApiRequests += 1;
  return config;
});

api.interceptors.response.use(
  (response) => {
    finishTrackedRequest(response.config);
    return response;
  },
  async (error) => {
    finishTrackedRequest(error.config);
    const config = error.config;
    const url = String(config?.url || '');
    const isAuthEndpoint = AUTH_PUBLIC_ENDPOINTS.some(endpoint => url.includes(endpoint));

    if (
      error.response?.status === 401 &&
      config &&
      !config.__dzfastRetried &&
      !isAuthEndpoint &&
      url.includes('/admin/') &&
      getRefreshToken()
    ) {
      config.__dzfastRetried = true;
      try {
        const newToken = await refreshSession();
        config.headers = { ...(config.headers || {}), Authorization: `Bearer ${newToken}` };
        return await api.request(config);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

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
