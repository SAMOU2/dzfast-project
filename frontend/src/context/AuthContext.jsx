import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api, clearAuthSession, getRefreshToken, hasAdminSession,
  saveAuthSession, setSessionListeners
} from '../api';

const AuthContext = createContext(null);
const PROFILE_KEY = 'dzfast_admin_profile';

// Permet d'afficher immédiatement le vrai cadre admin pendant /auth/me (ou le refresh automatique après 8h).
function readCachedProfile() {
  if (!hasAdminSession()) return null;
  try {
    const cached = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    return cached && typeof cached === 'object' ? cached : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(readCachedProfile);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSessionListeners({
      onRefreshed: (session) => { if (session?.admin) setAdmin(session.admin); },
      onExpired: () => setAdmin(null)
    });
    return () => setSessionListeners({ onRefreshed: null, onExpired: null });
  }, []);

  useEffect(() => {
    if (!hasAdminSession()) { setReady(true); return; }
    // Si l'access token (8h) a expiré, l'intercepteur Axios le renouvelle via le refresh token (7j) puis rejoue /me.
    api.get('/admin/auth/me')
      .then((r) => { setAdmin(r.data.admin); saveAuthSession({ admin: r.data.admin }); })
      .catch(() => { clearAuthSession(); setAdmin(null); })
      .finally(() => setReady(true));
  }, []);

  const applySession = useCallback((session) => {
    saveAuthSession(session);
    if (session?.admin) setAdmin(session.admin);
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/admin/auth/login', { email, password });
    applySession(data);
    setReady(true);
    return data.admin;
  };

  const logout = () => {
    const refreshToken = getRefreshToken();
    clearAuthSession();
    setAdmin(null);
    if (refreshToken) {
      // Révocation serveur best-effort dans le fichier refresh-tokens.json.
      api.post('/admin/auth/logout', { refresh_token: refreshToken }).catch(() => {});
    }
  };

  return <AuthContext.Provider value={{ admin, ready, login, logout, applySession }}>{children}</AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
