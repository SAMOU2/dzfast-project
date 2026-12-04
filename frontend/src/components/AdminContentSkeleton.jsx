import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getPendingApiRequests, getStartedApiRequests } from '../api';
import { useAuth } from '../context/AuthContext';

const POLL_INTERVAL = 40;
// Anti-clignotement uniquement si le squelette s'affiche ; pas d'attente artificielle si l'API répond vite.
const MIN_SKELETON_DURATION = 220;
// Si une page ne lance aucune requête, on ne garde pas le squelette indéfiniment.
const NO_REQUEST_GRACE = 320;
// Petite fenêtre de calme pour laisser s'enchaîner d'éventuelles requêtes dépendantes.
const QUIET_DURATION = 60;
const MAX_DURATION = 10000;

function skeletonVariant(pathname) {
  if (pathname === '/admin' || pathname === '/admin/') return 'dashboard';
  if (pathname.startsWith('/admin/commandes/')) return 'order-detail';
  if (pathname === '/admin/commandes') return 'orders';
  if (pathname === '/admin/pieces') return 'parts';
  if (pathname === '/admin/catalogue') return 'catalogue';
  if (pathname === '/admin/modeles') return 'models';
  if (pathname === '/admin/demandes') return 'requests';
  if (pathname === '/admin/reglages') return 'settings';
  return 'list';
}

function PageHeading({ actions = 0, backLink = false, subtitle = true }) {
  return (
    <div className="cs-page-heading">
      <div className="cs-page-heading-copy">
        {backLink && <span className="cs-bar cs-back-link" />}
        <span className="cs-bar cs-eyebrow" />
        <span className="cs-bar cs-title" />
        {subtitle && <span className="cs-bar cs-subtitle" />}
      </div>
      {actions > 0 && (
        <div className="cs-heading-actions">
          {Array.from({ length: actions }, (_, i) => <span className="cs-bar cs-action" key={`action-${i}`} />)}
        </div>
      )}
    </div>
  );
}

function StatusTabs({ count = 6 }) {
  return (
    <div className="cs-status-tabs">
      {Array.from({ length: count }, (_, i) => (
        <span className={`cs-bar cs-tab-pill${i === 0 ? ' is-first' : ''}`} style={{ width: 62 + ((i * 13) % 28) }} key={`tab-${i}`} />
      ))}
    </div>
  );
}

function FilterBar({ selects = 3 }) {
  return (
    <div className="cs-filterbar">
      <span className="cs-bar cs-search" />
      {Array.from({ length: selects }, (_, i) => <span className="cs-bar cs-select" key={`select-${i}`} />)}
    </div>
  );
}

function TableRows({ rows = 10, template = '1fr 1fr 1fr 1fr', leading = 'none', actions = false, pillCol = -1, withHeader = true }) {
  const columns = template.trim().split(/\s+/);
  const lastIndex = columns.length - 1;
  return (
    <div className="cs-rows" style={{ '--cs-cols': template }}>
      {withHeader && (
        <div className="cs-row cs-row-head">
          {columns.map((_, i) => <span className="cs-bar cs-th" key={`h-${i}`} />)}
        </div>
      )}
      {Array.from({ length: rows }, (_, row) => (
        <div className="cs-row" key={`r-${row}`}>
          {columns.map((_, col) => {
            if (col === 0 && leading === 'thumb') return <span className="cs-thumb" key={`c-${row}-${col}`} />;
            if (col === lastIndex && actions) {
              return <span className="cs-row-actions" key={`c-${row}-${col}`}><i className="cs-square" /><i className="cs-square" /></span>;
            }
            return (
              <span
                className={`cs-bar cs-cell${col === (leading === 'thumb' ? 1 : 0) ? ' cs-cell-main' : ''}${col === pillCol ? ' cs-pill' : ''}`}
                key={`c-${row}-${col}`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

function PartsSkeleton() {
  return (
    <>
      <PageHeading actions={1} />
      <section className="cs-panel cs-list-panel">
        <FilterBar selects={4} />
        <TableRows rows={10} template="40px 1.7fr 1fr 1fr .8fr .8fr .9fr 62px" leading="thumb" actions pillCol={6} />
      </section>
    </>
  );
}

function OrdersSkeleton() {
  return (
    <>
      <PageHeading />
      <StatusTabs count={6} />
      <section className="cs-panel cs-list-panel">
        <FilterBar selects={0} />
        <TableRows rows={10} template=".7fr 1fr 1fr 1.8fr 1fr .8fr .8fr 54px" actions pillCol={6} />
      </section>
    </>
  );
}

function OrderDetailSkeleton() {
  return (
    <>
      <PageHeading actions={2} backLink subtitle={false} />
      <div className="cs-status-track">
        {Array.from({ length: 4 }, (_, i) => <span className="cs-bar cs-status-step" key={`step-${i}`} />)}
      </div>
      <div className="cs-order-grid">
        <section className="cs-panel cs-detail-panel">
          <span className="cs-bar cs-panel-title" />
          {Array.from({ length: 8 }, (_, i) => (
            <div className="cs-detail-line" key={`dl-${i}`}>
              <span className="cs-bar cs-cell" style={{ width: 88 }} />
              <span className="cs-bar cs-cell" style={{ width: `${45 + ((i * 11) % 35)}%` }} />
            </div>
          ))}
        </section>
        <section className="cs-panel cs-detail-panel">
          <span className="cs-bar cs-panel-title" />
          <TableRows rows={3} template="1.8fr .5fr .8fr .8fr" />
          <div className="cs-totals">
            <span className="cs-bar cs-cell" />
            <span className="cs-bar cs-cell" />
            <span className="cs-bar cs-cell cs-total" />
          </div>
        </section>
      </div>
      <section className="cs-panel cs-status-actions">
        <span className="cs-bar cs-cell" style={{ width: 150 }} />
        <StatusTabs count={5} />
      </section>
    </>
  );
}

function CatalogueSkeleton() {
  return (
    <>
      <PageHeading />
      <div className="cs-management-grid">
        <section className="cs-panel cs-detail-panel">
          <span className="cs-bar cs-panel-title" />
          <div className="cs-inline-form"><span className="cs-bar cs-input" /><span className="cs-bar cs-btn" /><span className="cs-bar cs-preview" /></div>
          <div className="cs-mini-presets">
            {Array.from({ length: 12 }, (_, i) => <span className="cs-bar cs-mini-preset" key={`mp-${i}`} />)}
          </div>
          {Array.from({ length: 5 }, (_, i) => (
            <div className="cs-manage-row" key={`brand-${i}`}>
              <span className="cs-bar cs-logo-box" /><span className="cs-bar cs-cell cs-cell-main" /><span className="cs-bar cs-cell" />
            </div>
          ))}
        </section>
        <section className="cs-panel cs-detail-panel">
          <span className="cs-bar cs-panel-title" />
          <div className="cs-inline-form cs-model-form"><span className="cs-bar cs-input" /><span className="cs-bar cs-logo-box" /></div>
          <div className="cs-mini-presets cs-category-presets">
            {Array.from({ length: 10 }, (_, i) => <span className="cs-bar cs-mini-preset" key={`cp-${i}`} />)}
          </div>
          <div className="cs-inline-form"><span className="cs-bar cs-input" /><span className="cs-bar cs-btn" /></div>
          {Array.from({ length: 4 }, (_, i) => (
            <div className="cs-manage-row" key={`cat-${i}`}>
              <span className="cs-thumb" /><span className="cs-bar cs-cell cs-cell-main" /><span className="cs-bar cs-cell" />
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

function ModelsSkeleton() {
  return (
    <>
      <PageHeading />
      <section className="cs-panel cs-detail-panel">
        <span className="cs-bar cs-panel-title" />
        <div className="cs-inline-form cs-model-form">
          <span className="cs-bar cs-input" /><span className="cs-bar cs-input" /><span className="cs-bar cs-btn" />
        </div>
        <TableRows rows={10} template="1.6fr 1fr .6fr 70px" actions />
      </section>
    </>
  );
}

function RequestsSkeleton() {
  return (
    <>
      <PageHeading />
      <StatusTabs count={3} />
      <section className="cs-panel cs-list-panel">
        <TableRows rows={10} template=".9fr 1.1fr 2fr 1fr .8fr 1fr" pillCol={4} />
      </section>
    </>
  );
}

function SettingsSkeleton() {
  return (
    <>
      <PageHeading actions={1} />
      <section className="cs-panel cs-rates-panel">
        <div className="cs-panel-head-row">
          <div className="cs-page-heading-copy"><span className="cs-bar cs-panel-title" /><span className="cs-bar cs-subtitle" /></div>
          <span className="cs-bar cs-chip" />
        </div>
        <div className="cs-rate-rows">
          {Array.from({ length: 9 }, (_, i) => (
            <div className="cs-rate-row" key={`rate-${i}`}>
              <span className="cs-bar cs-cell cs-cell-main" />
              <span className="cs-bar cs-input" />
              <span className="cs-bar cs-input" />
            </div>
          ))}
        </div>
      </section>
      <div className="cs-two-columns">
        {[0, 1].map(panel => (
          <section className="cs-panel cs-detail-panel" key={`set-${panel}`}>
            <span className="cs-bar cs-panel-title" />
            {Array.from({ length: 4 }, (_, i) => <span className="cs-bar cs-input cs-input-block" key={`si-${panel}-${i}`} />)}
          </section>
        ))}
      </div>
    </>
  );
}

function GenericListSkeleton() {
  return (
    <>
      <PageHeading />
      <section className="cs-panel cs-list-panel">
        <FilterBar selects={1} />
        <TableRows rows={8} template="1.5fr 1fr 1fr .8fr" />
      </section>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="content-skeleton-dashboard">
      <div className="cs-dash-heading">
        <div className="cs-page-heading-copy">
          <span className="cs-bar cs-eyebrow" />
          <span className="cs-bar cs-dash-title" />
          <span className="cs-bar cs-subtitle" />
        </div>
        <span className="cs-bar cs-chip" />
      </div>

      <div className="cs-metrics">
        {Array.from({ length: 4 }, (_, i) => (
          <div className="cs-metric" key={`metric-${i}`}>
            <span className="cs-metric-icon" />
            <div>
              <span className="cs-bar cs-cell" style={{ width: '72%' }} />
              <span className="cs-bar cs-metric-value" />
              <span className="cs-bar cs-cell" style={{ width: '88%' }} />
            </div>
          </div>
        ))}
      </div>

      <div className="cs-dashboard-main">
        <div className="cs-panel cs-chart-panel">
          <div className="cs-panel-head-row">
            <div className="cs-page-heading-copy"><span className="cs-bar cs-panel-title" /><span className="cs-bar cs-subtitle" /></div>
            <span className="cs-bar cs-chip" />
          </div>
          <div className="cs-chart-area"><span /><span /><span /><span /><span /></div>
          <div className="cs-detail-line"><span className="cs-bar cs-cell" style={{ width: 90 }} /><span className="cs-bar cs-cell" style={{ width: 80 }} /></div>
        </div>
        <div className="cs-dashboard-side">
          {[0, 1].map(card => (
            <div className="cs-panel" key={`side-${card}`}>
              <span className="cs-bar cs-panel-title" />
              {Array.from({ length: 3 }, (_, i) => (
                <div className="cs-detail-line" key={`sl-${card}-${i}`}>
                  <span className="cs-bar cs-cell" style={{ width: '65%' }} />
                  <span className="cs-bar cs-tab-pill" style={{ width: 36, height: 18 }} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="cs-dashboard-bottom">
        {[0, 1].map(card => (
          <div className="cs-panel" key={`bottom-${card}`}>
            <span className="cs-bar cs-panel-title" />
            {Array.from({ length: 5 }, (_, i) => (
              <div className="cs-detail-line" key={`bl-${card}-${i}`}>
                <span className="cs-bar cs-cell" style={{ width: 70 }} />
                <span className="cs-bar cs-cell cs-cell-main" />
                <span className="cs-bar cs-tab-pill" style={{ width: 58, height: 18 }} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function renderVariant(variant) {
  switch (variant) {
    case 'dashboard': return <DashboardSkeleton />;
    case 'parts': return <PartsSkeleton />;
    case 'orders': return <OrdersSkeleton />;
    case 'order-detail': return <OrderDetailSkeleton />;
    case 'catalogue': return <CatalogueSkeleton />;
    case 'models': return <ModelsSkeleton />;
    case 'requests': return <RequestsSkeleton />;
    case 'settings': return <SettingsSkeleton />;
    default: return <GenericListSkeleton />;
  }
}

/**
 * Cohérence de navigation admin :
 * - Le vrai AdminLayout (sidebar + topbar) reste affiché et n'est jamais recouvert ni dupliqué.
 * - Dès le changement d'onglet (ou F5), seule .admin-content affiche le squelette correspondant à la page cible.
 * - La page réelle reste montée (masquée) : ses requêtes partent normalement, sans flash de contenu vide.
 * - Dès que les requêtes sont terminées, le contenu déjà rempli est révélé en douceur.
 */
export default function AdminContentSkeleton({ children }) {
  const location = useLocation();
  const { ready } = useAuth();
  const routeKey = `${location.pathname}${location.search}`;
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [renderedRoute, setRenderedRoute] = useState(routeKey);
  const routeStartedAtRef = useRef(Date.now());
  // Capturé pendant le render (avant les useEffect des pages enfants, qui s'exécutent avant ceux du parent).
  const requestsAtRouteStartRef = useRef(getStartedApiRequests());
  const sawActivityRef = useRef(false);
  const lastPathRef = useRef(null);
  const readyRef = useRef(ready);
  readyRef.current = ready;

  // Ajustement synchrone pendant le render : le squelette est présent dès le 1er commit de la nouvelle route,
  // sans aucune frame intermédiaire pouvant montrer une liste vide ou un ancien état.
  if (renderedRoute !== routeKey) {
    setRenderedRoute(routeKey);
    setShowSkeleton(true);
    setRevealed(false);
    routeStartedAtRef.current = Date.now();
    requestsAtRouteStartRef.current = getStartedApiRequests();
    sawActivityRef.current = false;
  }

  useLayoutEffect(() => {
    if (lastPathRef.current !== null && lastPathRef.current !== location.pathname) {
      window.scrollTo(0, 0);
    }
    lastPathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    if (!showSkeleton) return undefined;

    let cancelled = false;
    let timer = null;
    let quietSince = null;

    const tick = () => {
      if (cancelled) return;
      const now = Date.now();
      const elapsed = now - routeStartedAtRef.current;
      const authPending = !readyRef.current;
      const pending = getPendingApiRequests();

      if (getStartedApiRequests() > requestsAtRouteStartRef.current || pending > 0) {
        sawActivityRef.current = true;
      }

      if (elapsed >= MAX_DURATION) {
        setShowSkeleton(false);
        setRevealed(true);
        return;
      }

      if (pending === 0 && !authPending) {
        if (quietSince === null) quietSince = now;
      } else {
        quietSince = null;
      }

      const workAccountedFor = sawActivityRef.current || elapsed >= NO_REQUEST_GRACE;
      const minElapsed = elapsed >= MIN_SKELETON_DURATION;
      const quietLongEnough = quietSince !== null && now - quietSince >= QUIET_DURATION;

      if (workAccountedFor && quietLongEnough && minElapsed) {
        setShowSkeleton(false);
        setRevealed(true);
        return;
      }

      timer = window.setTimeout(tick, POLL_INTERVAL);
    };

    timer = window.setTimeout(tick, POLL_INTERVAL);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [routeKey, showSkeleton]);

  const variant = skeletonVariant(location.pathname);
  const isDark = variant === 'dashboard';

  return (
    <>
      <div
        className={`admin-content-outlet${showSkeleton ? ' is-loading' : ''}${!showSkeleton && revealed ? ' is-revealed' : ''}`}
        aria-hidden={showSkeleton || undefined}
      >
        {ready ? children : null}
      </div>

      {showSkeleton && (
        <div
          className={`dzfast-content-skeleton cs-theme-${isDark ? 'dark' : 'light'}`}
          role="status"
          aria-live="polite"
          aria-label="Chargement du contenu de la page"
          aria-busy="true"
        >
          <div aria-hidden="true">{renderVariant(variant)}</div>
        </div>
      )}
    </>
  );
}
