import { useEffect, useRef } from 'react';

/**
 * Resynchronise automatiquement les données quand l'utilisateur revient sur un onglet
 * qu'il avait quitté (ex. : enregistre une pièce dans l'onglet Admin puis revient sur l'onglet Boutique).
 * Ne déclenche AUCUNE requête au montage initial et ignore les retours rapides (< minIntervalMs).
 */
export default function useRefetchOnVisible(onVisible, { minIntervalMs = 5000, enabled = true } = {}) {
  const callbackRef = useRef(onVisible);
  callbackRef.current = onVisible;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const lastRunRef = useRef(Date.now());
  const leftTabRef = useRef(false);

  useEffect(() => {
    const run = () => {
      if (!enabledRef.current) return;
      const now = Date.now();
      if (now - lastRunRef.current < minIntervalMs) return;
      lastRunRef.current = now;
      callbackRef.current?.();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        leftTabRef.current = true;
        return;
      }
      if (leftTabRef.current) {
        leftTabRef.current = false;
        run();
      }
    };
    const handleBlur = () => { leftTabRef.current = true; };
    const handleFocus = () => {
      if (leftTabRef.current) {
        leftTabRef.current = false;
        run();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [minIntervalMs]);
}
