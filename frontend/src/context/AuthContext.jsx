import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!localStorage.getItem('dzfast_admin_token')) { setReady(true); return; }
    api.get('/admin/auth/me').then((r) => setAdmin(r.data.admin)).catch(() => localStorage.removeItem('dzfast_admin_token')).finally(() => setReady(true));
  }, []);
  const login = async (email, password) => {
    const { data } = await api.post('/admin/auth/login', { email, password });
    localStorage.setItem('dzfast_admin_token', data.token); setAdmin(data.admin); return data.admin;
  };
  const logout = () => { localStorage.removeItem('dzfast_admin_token'); setAdmin(null); };
  return <AuthContext.Provider value={{ admin, ready, login, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
