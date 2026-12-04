import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Rotate3d, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { imageSrc } from '../api';
import { buildPhoto3dAsset } from '../utils/photo3d';
import { useLanguage } from '../context/LanguageContext';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 1.75;
const AUTO_SPEED = 22; // degrés / seconde (~16 s par tour complet)
const RESUME_DELAY = 1800;
const MAX_PITCH = 55;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Présente une photo plane (PNG/JPG/WebP) sous forme de volume 3D manipulable à 360° :
 * empilement de tranches GPU (preserve-3d) à partir de la silhouette de la pièce,
 * rotation automatique + glissement avec inertie, zoom et ombre dynamique.
 */
export default function Photo3DRotator({ photo, partName = '', onReady }) {
  const { isArabic } = useLanguage();
  const rawUrl = imageSrc(photo?.image_url);
  const [asset, setAsset] = useState(null);
  const [failed, setFailed] = useState(false);
  const [autoRotate, setAutoRotate] = useState(() => !prefersReducedMotion());
  const [zoomLevel, setZoomLevel] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 520, height: 390 });

  const stageRef = useRef(null);
  const objectRef = useRef(null);
  const shadowRef = useRef(null);
  const pointersRef = useRef(new Map());
  const viewRef = useRef({
    yaw: -24,
    pitch: -9,
    zoom: 1,
    velocity: 0,
    autoSpeed: 0,
    auto: autoRotate,
    dragging: false,
    visible: true,
    lastInteraction: -10000
  });

  useEffect(() => { viewRef.current.auto = autoRotate; }, [autoRotate]);

  useEffect(() => {
    let alive = true;
    setAsset(null);
    setFailed(false);
    Object.assign(viewRef.current, { yaw: -24, pitch: -9, zoom: 1, velocity: 0, autoSpeed: 0, lastInteraction: -10000 });
    setZoomLevel(1);
    pointersRef.current.clear();

    buildPhoto3dAsset(rawUrl)
      .then(result => {
        if (!alive) return;
        setAsset(result);
        onReady?.();
      })
      .catch(() => {
        if (!alive) return;
        setFailed(true);
        onReady?.();
      });

    return () => { alive = false; };
  }, [rawUrl]);

  // Mesure de la scène pour dimensionner le volume 3D sans déformer le ratio de la pièce.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const measure = () => {
      const width = stage.clientWidth || 520;
      const height = stage.clientHeight || 390;
      setStageSize(old => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure);
      observer.observe(stage);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Met en pause le rendu quand la scène sort de l'écran ou que l'onglet est masqué.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver(entries => {
      viewRef.current.visible = entries[0]?.isIntersecting !== false;
    }, { rootMargin: '80px' });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const setZoom = useCallback(next => {
    const value = clamp(next, MIN_ZOOM, MAX_ZOOM);
    viewRef.current.zoom = value;
    viewRef.current.lastInteraction = typeof performance !== 'undefined' ? performance.now() : Date.now();
    setZoomLevel(value);
  }, []);

  const resetView = useCallback(() => {
    Object.assign(viewRef.current, {
      yaw: -24,
      pitch: -9,
      zoom: 1,
      velocity: 0,
      lastInteraction: -10000
    });
    setZoomLevel(1);
  }, []);

  // Zoom molette (écouteur non passif pour autoriser preventDefault sans avertissement React).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !asset) return undefined;
    const onWheel = event => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.1 : -0.1;
      setZoom(viewRef.current.zoom + delta);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [asset, setZoom]);

  const geometry = useMemo(() => {
    if (!asset) return null;
    const aspect = asset.aspect > 0 ? asset.aspect : 1;
    const maxW = Math.max(120, stageSize.width * 0.74);
    const maxH = Math.max(110, stageSize.height * 0.64);
    let width = maxW;
    let height = width / aspect;
    if (height > maxH) {
      height = maxH;
      width = height * aspect;
    }
    const slices = asset.cutout ? 14 : 10;
    const depth = clamp(Math.min(width, height) * asset.depthRatio * 1.6, 7, 18);
    return { width: Math.round(width * 10) / 10, height: Math.round(height * 10) / 10, slices, depth };
  }, [asset, stageSize]);

  // Boucle d'animation hors React : uniquement des écritures transform/opacity sur le compositeur GPU.
  useEffect(() => {
    if (!asset || !geometry) return undefined;
    let rafId = null;
    let lastTime = null;
    let lastPaintKey = '';

    const paint = () => {
      const view = viewRef.current;
      const key = `${view.yaw.toFixed(2)}|${view.pitch.toFixed(2)}|${view.zoom.toFixed(3)}`;
      if (key === lastPaintKey) return;
      lastPaintKey = key;

      if (objectRef.current) {
        objectRef.current.style.transform = `rotateX(${view.pitch.toFixed(2)}deg) rotateY(${view.yaw.toFixed(2)}deg) scale3d(${view.zoom},${view.zoom},${view.zoom})`;
        const rad = (view.yaw * Math.PI) / 180;
        const facing = Math.cos(rad);
        const glossX = 50 - Math.sin(rad) * 55;
        const gloss = Math.max(0, facing) * 0.24;
        objectRef.current.style.setProperty('--p3d-gloss-x', `${glossX.toFixed(1)}%`);
        objectRef.current.style.setProperty('--p3d-gloss', gloss.toFixed(3));
      }

      if (shadowRef.current) {
        const rad = (view.yaw * Math.PI) / 180;
        const cosY = Math.abs(Math.cos(rad));
        const cosX = Math.cos((view.pitch * Math.PI) / 180);
        const scaleX = (0.34 + 0.66 * cosY) * cosX;
        const shiftX = -Math.sin(rad) * geometry.width * 0.08 * view.zoom;
        const floorY = (geometry.height * view.zoom * Math.max(0.55, cosX)) / 2 + Math.min(34, geometry.height * 0.14);
        shadowRef.current.style.width = `${Math.max(40, geometry.width * view.zoom * 0.92)}px`;
        shadowRef.current.style.opacity = String(0.32 + 0.5 * cosY);
        shadowRef.current.style.transform = `translate3d(calc(-50% + ${shiftX.toFixed(1)}px), ${floorY.toFixed(1)}px, 0) scaleX(${scaleX.toFixed(3)})`;
      }
    };

    const frame = now => {
      const view = viewRef.current;
      const dt = lastTime === null ? 0.016 : Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const active = view.visible && !document.hidden;
      if (active) {
        if (!view.dragging) {
          if (Math.abs(view.velocity) > 0.04) {
            view.yaw += view.velocity * (dt * 60);
            view.velocity *= Math.pow(0.05, dt);
            view.lastInteraction = now;
            view.autoSpeed = 0;
          } else {
            view.velocity = 0;
            if (view.auto && now - view.lastInteraction >= RESUME_DELAY) {
              view.autoSpeed += (AUTO_SPEED - view.autoSpeed) * Math.min(1, dt * 2.2);
              view.yaw += view.autoSpeed * dt;
            } else {
              view.autoSpeed = 0;
            }
          }
        }
        if (Math.abs(view.yaw) > 720) view.yaw %= 360;
        paint();
      }
      rafId = window.requestAnimationFrame(frame);
    };

    paint();
    rafId = window.requestAnimationFrame(frame);
    return () => { if (rafId !== null) window.cancelAnimationFrame(rafId); };
  }, [asset, geometry]);

  const handlePointerDown = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    pointersRef.current.set(event.pointerId, {
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      type: event.pointerType,
      lock: event.pointerType === 'mouse' ? '3d' : null
    });
    viewRef.current.velocity = 0;
    viewRef.current.autoSpeed = 0;
    viewRef.current.lastInteraction = now;
    if (event.pointerType === 'mouse') {
      event.currentTarget.setPointerCapture?.(event.pointerId);
      viewRef.current.dragging = true;
      setDragging(true);
    }
  };

  const handlePointerMove = event => {
    const pointer = pointersRef.current.get(event.pointerId);
    if (!pointer || pointer.lock === 'scroll') return;
    const dxTotal = event.clientX - pointer.startX;
    const dyTotal = event.clientY - pointer.startY;

    if (!pointer.lock) {
      if (Math.hypot(dxTotal, dyTotal) < 7) return;
      // Sur tactile, un geste principalement vertical reste un défilement de page.
      if (Math.abs(dyTotal) > Math.abs(dxTotal) * 1.15) {
        pointer.lock = 'scroll';
        return;
      }
      pointer.lock = '3d';
      event.currentTarget.setPointerCapture?.(event.pointerId);
      viewRef.current.dragging = true;
      setDragging(true);
    }

    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;

    const view = viewRef.current;
    const yawDelta = dx * 0.55;
    view.yaw += yawDelta;
    view.pitch = clamp(view.pitch - dy * 0.28, -MAX_PITCH, MAX_PITCH);
    view.velocity = view.velocity * 0.55 + yawDelta * 0.45;
    view.lastInteraction = typeof performance !== 'undefined' ? performance.now() : Date.now();
  };

  const finishPointer = event => {
    const pointer = pointersRef.current.get(event.pointerId);
    pointersRef.current.delete(event.pointerId);
    viewRef.current.lastInteraction = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (pointer?.lock === 'scroll') viewRef.current.velocity = 0;
    if (pointersRef.current.size === 0) {
      viewRef.current.dragging = false;
      setDragging(false);
    }
  };

  const handleKeyDown = event => {
    const view = viewRef.current;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const stopAutoTemporarily = () => { view.velocity = 0; view.lastInteraction = now; };
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      stopAutoTemporarily();
      view.yaw += event.key === 'ArrowLeft' ? -18 : 18;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      stopAutoTemporarily();
      view.pitch = clamp(view.pitch + (event.key === 'ArrowUp' ? 10 : -10), -MAX_PITCH, MAX_PITCH);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoom(view.zoom + 0.15);
    } else if (event.key === '-') {
      event.preventDefault();
      setZoom(view.zoom - 0.15);
    } else if (event.key === ' ') {
      event.preventDefault();
      setAutoRotate(old => !old);
    } else if (event.key === 'Escape' || event.key === 'Home') {
      event.preventDefault();
      resetView();
    }
  };

  const layers = useMemo(() => {
    if (!asset || !geometry) return [];
    const { slices, depth } = geometry;
    return Array.from({ length: slices }, (_, index) => {
      const z = -depth / 2 + (index / (slices - 1)) * depth;
      const isFront = index === slices - 1;
      const isBack = index === 0;
      return {
        key: index,
        z: Math.round(z * 100) / 100,
        url: isFront ? asset.faceUrl : isBack ? asset.backUrl : asset.edgeUrl,
        role: isFront ? 'front' : isBack ? 'back' : 'edge'
      };
    });
  }, [asset, geometry]);

  const maskStyle = asset?.maskUrl
    ? { WebkitMaskImage: `url("${asset.maskUrl}")`, maskImage: `url("${asset.maskUrl}")` }
    : undefined;

  return (
    <div
      ref={stageRef}
      className={`p3d-stage${dragging ? ' is-dragging' : ''}${asset ? ' is-ready' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={finishPointer}
      onKeyDown={handleKeyDown}
      role="group"
      tabIndex={0}
      data-testid="photo-3d-stage"
      aria-label={isArabic
        ? `${partName} — عرض دوران ثلاثي الأبعاد. اسحب أفقيًا لتدوير القطعة 360 درجة.`
        : `${partName} — rotation 3D. Faites glisser pour tourner la pièce à 360 degrés, molette ou boutons pour zoomer.`}
    >
      <div className="p3d-backdrop-ring" aria-hidden="true" />
      <div ref={shadowRef} className="p3d-floor-shadow" aria-hidden="true" />

      {!asset && !failed && (
        <div className="media-loading-skeleton" role="status" aria-live="polite">
          <div className="skeleton-bars"><span/><span/><span/></div>
          <div className="skeleton-loading-label">{isArabic ? 'جارٍ تحضير العرض ثلاثي الأبعاد…' : 'Préparation de la rotation 3D…'}</div>
        </div>
      )}

      {failed && (
        <div className="p3d-fallback">
          <img src={rawUrl} alt={partName} />
          <p>{isArabic ? 'تعذر تحميل الصورة.' : 'Impossible de charger la photo.'}</p>
        </div>
      )}

      {asset && geometry && (
        <div className="p3d-scene" aria-hidden="true">
          <div
            ref={objectRef}
            className="p3d-object"
            data-cutout={asset.cutout ? 'true' : 'false'}
            style={{
              width: `${geometry.width}px`,
              height: `${geometry.height}px`,
              '--p3d-half-depth': `${geometry.depth / 2}px`
            }}
          >
            {layers.map(layer => (
              <div
                key={layer.key}
                className={`p3d-layer p3d-layer-${layer.role}`}
                style={{
                  backgroundImage: `url("${layer.url}")`,
                  transform: `translateZ(${layer.z}px)`
                }}
              />
            ))}
            {asset.maskUrl && (
              <div
                className="p3d-sheen"
                style={{ ...maskStyle, transform: `translateZ(${geometry.depth / 2 + 0.25}px)` }}
              />
            )}
          </div>
        </div>
      )}

      {asset && (
        <>
          <span className="p3d-badge"><Rotate3d size={13}/> {isArabic ? 'تدوير 3D · 360°' : 'Rotation 3D · 360°'}</span>

          <div className="p3d-controls" onPointerDown={event => event.stopPropagation()}>
            <button
              type="button"
              className={`p3d-control-btn${autoRotate ? ' is-active' : ''}`}
              onClick={() => setAutoRotate(old => !old)}
              aria-pressed={autoRotate}
              title={autoRotate ? (isArabic ? 'إيقاف الدوران التلقائي' : 'Mettre en pause la rotation automatique') : (isArabic ? 'تشغيل الدوران التلقائي' : 'Lancer la rotation automatique')}
              aria-label={autoRotate ? (isArabic ? 'إيقاف الدوران التلقائي' : 'Pause rotation automatique') : (isArabic ? 'تشغيل الدوران التلقائي' : 'Rotation automatique')}
            >
              {autoRotate ? <Pause size={15}/> : <Play size={15}/>}
            </button>
            <button
              type="button"
              className="p3d-control-btn"
              onClick={resetView}
              title={isArabic ? 'إعادة ضبط العرض' : 'Réinitialiser la vue'}
              aria-label={isArabic ? 'إعادة ضبط العرض' : 'Réinitialiser la vue 3D'}
            >
              <RotateCcw size={15}/>
            </button>
            <span className="p3d-control-sep" aria-hidden="true" />
            <button
              type="button"
              className="p3d-control-btn"
              onClick={() => setZoom(viewRef.current.zoom - 0.15)}
              disabled={zoomLevel <= MIN_ZOOM + 0.001}
              title={isArabic ? 'تصغير' : 'Zoom arrière'}
              aria-label={isArabic ? 'تصغير' : 'Zoom arrière'}
            >
              <ZoomOut size={15}/>
            </button>
            <button
              type="button"
              className="p3d-control-btn"
              onClick={() => setZoom(viewRef.current.zoom + 0.15)}
              disabled={zoomLevel >= MAX_ZOOM - 0.001}
              title={isArabic ? 'تكبير' : 'Zoom avant'}
              aria-label={isArabic ? 'تكبير' : 'Zoom avant'}
            >
              <ZoomIn size={15}/>
            </button>
          </div>

          <span className="media-photo-hint p3d-hint">
            <Rotate3d size={14}/>
            {autoRotate
              ? (isArabic ? 'دوران تلقائي · اسحب للتحكم' : 'Rotation auto · Glissez pour contrôler à 360°')
              : (isArabic ? 'اسحب للتدوير · عجلة الفأرة للتكبير' : 'Glissez pour tourner · Molette ou ± pour zoomer')}
          </span>
        </>
      )}
    </div>
  );
}
