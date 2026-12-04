
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getPendingApiRequests } from '../api';

/** Skeleton global réservé aux pages administrateur. */
export default function GlobalRouteLoader() {
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;
  const previousRoute = useRef(null);
  const timerRef = useRef(null);
  const [visible, setVisible] = useState(false);

  const isAdmin = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (!isAdmin) {
      setVisible(false);
      previousRoute.current = routeKey;

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      return undefined;
    }

    if (previousRoute.current === null) {
      previousRoute.current = routeKey;
      return undefined;
    }

    if (previousRoute.current === routeKey) return undefined;

    previousRoute.current = routeKey;
    setVisible(true);

    const startedAt = Date.now();
    const minimumDuration = 260;
    const maximumDuration = 12000;

    const checkReady = () => {
      const elapsed = Date.now() - startedAt;

      if (
        (elapsed >= minimumDuration && getPendingApiRequests() === 0) ||
        elapsed >= maximumDuration
      ) {
        setVisible(false);
        timerRef.current = null;
        return;
      }

      timerRef.current = window.setTimeout(checkReady, 80);
    };

    timerRef.current = window.setTimeout(checkReady, 80);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [routeKey, isAdmin]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  // Aucun faux menu ou skeleton global sur la boutique client.
  if (!isAdmin || !visible) return null;

  return (
    <div
      className="dzfast-route-loading dzfast-route-loading-admin"
      role="status"
      aria-live="polite"
      aria-label="Mise à jour de la page"
      aria-busy="true"
    >
      <aside className="route-skeleton-sidebar" aria-hidden="true">
        <span className="route-skeleton-brand" />
        <span className="route-skeleton-group-label" />

        {Array.from({ length: 5 }, (_, index) => (
          <span className="route-skeleton-nav-row" key={`nav-a-${index}`} />
        ))}

        <span className="route-skeleton-group-label route-skeleton-group-spaced" />

        {Array.from({ length: 3 }, (_, index) => (
          <span
            className="route-skeleton-nav-row route-skeleton-nav-short"
            key={`nav-b-${index}`}
          />
        ))}

        <span className="route-skeleton-user" />
      </aside>

      <main className="route-skeleton-content" aria-hidden="true">
        <div className="route-skeleton-topbar">
          <span className="route-skeleton-heading" />
          <span className="route-skeleton-search" />
          <span className="route-skeleton-avatar" />
        </div>

        <div className="route-skeleton-body">
          <div className="route-skeleton-title" />
          <div className="route-skeleton-subtitle" />

          <div className="route-skeleton-metrics">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="route-skeleton-metric" key={`metric-${index}`}>
                <span />
                <i />
                <b />
              </div>
            ))}
          </div>

          <div className="route-skeleton-grid">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="route-skeleton-card" key={`card-${index}`}>
                <span className="route-skeleton-image" />
                <i />
                <i />
                <b />
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
