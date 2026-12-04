import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getPendingApiRequests, getStartedApiRequests } from '../api';
import { useLanguage } from '../context/LanguageContext';

const POLL_INTERVAL = 40;
// Plancher anti-clignotement uniquement lorsqu'une requête API a réellement eu lieu.
const MIN_SKELETON_DURATION = 220;
// Page sans appel API au montage (/demande, /confirmation, /suivi, /panier vide) : révélée au 1er tick, sans délai artificiel.
const NO_REQUEST_GRACE = 40;
const QUIET_DURATION = 60;
const MAX_DURATION = 10000;

export function siteSkeletonVariant(pathname) {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/catalog')) return 'catalog';
  if (pathname.startsWith('/marque/')) return 'brand';
  if (pathname.startsWith('/modele/')) return 'model';
  if (pathname.startsWith('/piece/')) return 'product';
  if (pathname.startsWith('/panier')) return 'cart';
  if (pathname.startsWith('/suivi')) return 'track';
  if (pathname.startsWith('/demande')) return 'request';
  return 'generic';
}

function Breadcrumbs({ parts = 2 }) {
  return (
    <div className="sk-breadcrumbs">
      {Array.from({ length: parts }, (_, i) => (
        <span key={`bc-${i}`} style={{ display: 'contents' }}>
          {i > 0 && <i className="sk-bc-sep">/</i>}
          <span className="cs-bar sk-bc-item" style={{ width: 56 + ((i * 23) % 48) }} />
        </span>
      ))}
    </div>
  );
}

function SectionHeading({ link = true, soft = false }) {
  return (
    <div className={`sk-section-heading${soft ? ' sk-section-heading-soft' : ''}`}>
      <div className="sk-heading-copy">
        <span className="cs-bar sk-eyebrow" />
        <span className="cs-bar sk-h2" />
      </div>
      {link && <span className="cs-bar sk-text-link" />}
    </div>
  );
}

function PageTitle({ withLogo = false, centered = false }) {
  return (
    <div className={`sk-page-title${centered ? ' is-centered' : ''}`}>
      {withLogo && <span className="cs-bar sk-brand-title-logo" />}
      <div className="sk-heading-copy">
        <span className="cs-bar sk-eyebrow" />
        <span className="cs-bar sk-h1" />
        <span className="cs-bar sk-subtitle" />
      </div>
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="sk-product-card">
      <div className="sk-product-image">
        <span className="cs-bar sk-badge-pill" />
      </div>
      <div className="sk-product-body">
        <span className="cs-bar sk-card-eyebrow" />
        <span className="cs-bar sk-card-name" />
        <span className="cs-bar sk-card-name is-short" />
        <span className="cs-bar sk-card-price" />
        <div className="sk-card-actions">
          <span className="cs-bar sk-card-btn" />
          <span className="cs-bar sk-card-btn" />
        </div>
      </div>
    </div>
  );
}

function ProductGridSkeleton({ count = 8 }) {
  return (
    <div className="sk-product-grid">
      {Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={`p-${i}`} />)}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="sk-home">
      <section className="sk-hero">
        <div className="container sk-hero-grid">
          <div className="sk-hero-copy">
            <span className="cs-bar sk-eyebrow" />
            <span className="cs-bar sk-hero-title" />
            <span className="cs-bar sk-hero-title is-short" />
            <span className="cs-bar sk-hero-line" />
            <span className="cs-bar sk-hero-line is-short" />
            <span className="cs-bar sk-hero-cta" />
          </div>
          <div className="sk-hero-art">
            <span className="cs-bar sk-hero-phone" />
            <span className="cs-bar sk-hero-badge" />
          </div>
        </div>
      </section>

      <section className="sk-trust">
        <div className="container sk-trust-grid">
          {[0, 1, 2].map(i => (
            <div className="sk-trust-item" key={`trust-${i}`}>
              <span className="cs-bar sk-trust-icon" />
              <span className="cs-bar sk-trust-label" />
            </div>
          ))}
        </div>
      </section>

      <section className="sk-section container">
        <SectionHeading />
        <div className="sk-category-grid">
          {Array.from({ length: 4 }, (_, i) => (
            <div className="sk-category-tile" key={`cat-${i}`}>
              <span className="cs-bar sk-category-icon" />
              <span className="cs-bar sk-category-name" />
              <span className="cs-bar sk-category-arrow" />
            </div>
          ))}
        </div>
      </section>

      <section className="sk-section sk-soft sk-brands-band">
        <div className="container">
          <SectionHeading link={false} />
        </div>
        <div className="sk-brand-marquee">
          {Array.from({ length: 7 }, (_, i) => (
            <div className="sk-brand-tile" key={`brand-${i}`}>
              <span className="cs-bar sk-brand-logo" />
            </div>
          ))}
        </div>
      </section>

      <section className="sk-section container">
        <SectionHeading />
        <ProductGridSkeleton count={4} />
      </section>
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <Breadcrumbs parts={2} />
      <PageTitle />
      <div className="sk-catalog-toolbar">
        <div className="sk-catalog-search">
          <span className="cs-bar sk-input" />
          <span className="cs-bar sk-search-btn" />
        </div>
        <div className="sk-filter-controls">
          <span className="cs-bar sk-filter-icon" />
          {Array.from({ length: 4 }, (_, i) => <span className="cs-bar sk-select" key={`sel-${i}`} />)}
        </div>
      </div>
      <ProductGridSkeleton count={12} />
      <div className="sk-pagination">
        <span className="cs-bar sk-page-btn" />
        <span className="cs-bar sk-page-label" />
        <span className="cs-bar sk-page-btn" />
      </div>
    </div>
  );
}

function BrandSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <Breadcrumbs parts={2} />
      <PageTitle withLogo />
      <div className="sk-model-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div className="sk-model-card" key={`model-${i}`}>
            <span className="cs-bar sk-model-thumb" />
            <div className="sk-model-copy">
              <span className="cs-bar sk-model-name" />
              <span className="cs-bar sk-model-count" />
            </div>
            <span className="cs-bar sk-model-btn" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ModelSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <Breadcrumbs parts={3} />
      <PageTitle />
      <ProductGridSkeleton count={8} />
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <Breadcrumbs parts={4} />
      <div className="sk-product-detail">
        <div className="sk-media-col">
          <div className="cs-bar sk-media-stage" />
          <div className="sk-media-thumbs">
            {Array.from({ length: 4 }, (_, i) => <span className="cs-bar sk-media-thumb" key={`th-${i}`} />)}
          </div>
        </div>
        <div className="sk-detail-info">
          <span className="cs-bar sk-eyebrow" style={{ width: '62%' }} />
          <span className="cs-bar sk-detail-title" />
          <span className="cs-bar sk-detail-price" />
          <span className="cs-bar sk-detail-line" />
          <span className="cs-bar sk-detail-line" />
          <span className="cs-bar sk-detail-line is-short" />
          <span className="cs-bar sk-stock-pill" />
          <div className="sk-qty-row">
            <span className="cs-bar sk-qty-label" />
            <span className="cs-bar sk-qty-box" />
            <span className="cs-bar sk-qty-box is-num" />
            <span className="cs-bar sk-qty-box" />
          </div>
          <div className="sk-detail-actions">
            <span className="cs-bar sk-detail-btn" />
            <span className="cs-bar sk-detail-btn" />
            <span className="cs-bar sk-detail-btn is-share" />
          </div>
        </div>
      </div>
    </div>
  );
}

function CartSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <PageTitle />
      <div className="sk-cart-layout">
        <div className="sk-cart-items">
          {Array.from({ length: 2 }, (_, i) => (
            <div className="sk-cart-item" key={`ci-${i}`}>
              <span className="cs-bar sk-cart-thumb" />
              <div className="sk-cart-copy">
                <span className="cs-bar sk-card-name" />
                <span className="cs-bar sk-card-price" />
                <span className="cs-bar sk-cart-qty" />
              </div>
              <span className="cs-bar sk-cart-total" />
            </div>
          ))}
        </div>
        <div className="sk-cart-summary">
          <span className="cs-bar sk-h2" style={{ width: 150, height: 18 }} />
          {[0, 1, 2].map(i => (
            <div className="sk-summary-row" key={`sr-${i}`}>
              <span className="cs-bar" style={{ width: '42%' }} />
              <span className="cs-bar" style={{ width: '28%' }} />
            </div>
          ))}
          <span className="cs-bar sk-summary-cta" />
        </div>
      </div>
    </div>
  );
}

function TrackSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <PageTitle centered />
      <div className="sk-form-card is-track">
        <span className="cs-bar sk-field-label" />
        <span className="cs-bar sk-input" />
        <span className="cs-bar sk-field-label" />
        <span className="cs-bar sk-input" />
        <span className="cs-bar sk-submit-btn" />
      </div>
    </div>
  );
}

function RequestSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <div className="sk-request-layout">
        <PageTitle />
        <div className="sk-form-card">
          <span className="cs-bar sk-field-label" />
          <span className="cs-bar sk-input" />
          <span className="cs-bar sk-field-label" />
          <span className="cs-bar sk-textarea" />
          <span className="cs-bar sk-field-label" />
          <span className="cs-bar sk-input" />
          <span className="cs-bar sk-submit-btn" />
        </div>
      </div>
    </div>
  );
}

function GenericSkeleton() {
  return (
    <div className="container page-shell sk-page">
      <div className="sk-generic-card">
        <span className="cs-bar sk-success-circle" />
        <span className="cs-bar sk-eyebrow" />
        <span className="cs-bar sk-h1" />
        <span className="cs-bar sk-subtitle" />
        <span className="cs-bar sk-submit-btn" />
      </div>
    </div>
  );
}

function renderSiteVariant(variant) {
  switch (variant) {
    case 'home': return <HomeSkeleton />;
    case 'catalog': return <CatalogSkeleton />;
    case 'brand': return <BrandSkeleton />;
    case 'model': return <ModelSkeleton />;
    case 'product': return <ProductSkeleton />;
    case 'cart': return <CartSkeleton />;
    case 'track': return <TrackSkeleton />;
    case 'request': return <RequestSkeleton />;
    default: return <GenericSkeleton />;
  }
}

/**
 * Même contrat de navigation que AdminContentSkeleton, appliqué à la boutique :
 * - Le vrai SiteHeader et le vrai SiteFooter restent affichés en permanence (jamais recouverts ni dupliqués).
 * - Dès le changement de route/filtre (ou F5), seule la zone de contenu affiche le squelette adapté à la page cible.
 * - La page réelle reste montée (masquée) : ses requêtes partent immédiatement, sans flash de « Aucun produit » ni liste vide.
 * - Révélation dès que les requêtes sont terminées (60 ms de calme), plancher anti-clignotement de 220 ms si requête,
 *   et révélation immédiate (1er tick) pour les pages statiques sans requête au montage.
 */
export default function SiteContentSkeleton({ children }) {
  const location = useLocation();
  const { isArabic } = useLanguage();
  const routeKey = `${location.pathname}${location.search}`;
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [renderedRoute, setRenderedRoute] = useState(routeKey);
  const routeStartedAtRef = useRef(Date.now());
  // Capturé pendant le render, avant les useEffect des pages enfants (exécutés avant ceux du parent).
  const requestsAtRouteStartRef = useRef(getStartedApiRequests());
  const sawActivityRef = useRef(false);
  const lastPathRef = useRef(null);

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
      const pending = getPendingApiRequests();

      if (getStartedApiRequests() > requestsAtRouteStartRef.current || pending > 0) {
        sawActivityRef.current = true;
      }

      if (elapsed >= MAX_DURATION) {
        setShowSkeleton(false);
        setRevealed(true);
        return;
      }

      if (pending === 0) {
        if (quietSince === null) quietSince = now;
      } else {
        quietSince = null;
      }

      const hadRequests = sawActivityRef.current;
      const workAccountedFor = hadRequests || elapsed >= NO_REQUEST_GRACE;
      const minElapsed = hadRequests ? elapsed >= MIN_SKELETON_DURATION : true;
      const quietLongEnough = quietSince !== null && now - quietSince >= (hadRequests ? QUIET_DURATION : 0);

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

  const variant = siteSkeletonVariant(location.pathname);

  return (
    <>
      <div
        className={`site-content-outlet${showSkeleton ? ' is-loading' : ''}${!showSkeleton && revealed ? ' is-revealed' : ''}`}
        aria-hidden={showSkeleton || undefined}
      >
        {children}
      </div>

      {showSkeleton && (
        <div
          className={`dzfast-content-skeleton sk-root sk-variant-${variant}`}
          role="status"
          aria-live="polite"
          aria-busy="true"
          aria-label={isArabic ? 'جارٍ تحميل الصفحة' : 'Chargement de la page'}
        >
          <div aria-hidden="true">{renderSiteVariant(variant)}</div>
        </div>
      )}
    </>
  );
}
