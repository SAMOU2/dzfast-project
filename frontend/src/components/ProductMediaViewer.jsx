import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, Rotate3d, RotateCw, Box as BoxIcon } from 'lucide-react';
import { imageSrc } from '../api';
import { useLanguage } from '../context/LanguageContext';
import Photo3DRotator from './Photo3DRotator';

function MediaSkeleton({ label = 'Chargement...' }) {
  return <div className="media-loading-skeleton" role="status" aria-live="polite" aria-label={label}>
    <div className="skeleton-bars"><span/><span/><span/></div>
    <div className="skeleton-loading-label">{label}</div>
  </div>;
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const pickDefaultMode = (hasPhotos, hasFrames, hasLegacy3d) => (
  hasLegacy3d ? '3d' : hasPhotos ? 'spin3d' : hasFrames ? '360' : '3d'
);

/**
 * Par défaut, une photo importée (PNG/JPG/WebP) est présentée en rotation 3D interactive.
 * L'onglet Photo (perspective 2.5D + zoom) reste disponible, ainsi que les anciennes séquences 360° et GLB.
 */
export default function ProductMediaViewer({ part }) {
  const gallery = part.images || [];
  const frames = part.images360 || [];
  const hasLegacy3d = Boolean(part.model_3d_url);
  const [mode, setMode] = useState(() => pickDefaultMode(gallery.length > 0, frames.length > 0, hasLegacy3d));
  const [photoIndex, setPhotoIndex] = useState(0);
  const [frameIndex, setFrameIndex] = useState(0);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [modelModuleReady, setModelModuleReady] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0, scale: 1 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null);
  const pointerMap = useRef(new Map());
  const pinchRef = useRef(null);
  const modelViewerRef = useRef(null);
  const { isArabic } = useLanguage();

  useEffect(() => {
    setMode(pickDefaultMode(gallery.length > 0, frames.length > 0, hasLegacy3d));
    setPhotoIndex(0);
    setFrameIndex(0);
    setPhotoLoaded(false);
    setFrameLoaded(false);
    setModelReady(false);
    setModelError(false);
    setModelModuleReady(false);
    setTilt({ x: 0, y: 0, scale: 1 });
    setDragging(false);
    dragRef.current = null;
    pointerMap.current.clear();
    pinchRef.current = null;
  }, [part.id, gallery.length, frames.length, hasLegacy3d]);

  useEffect(() => {
    if (!modelModuleReady || !modelViewerRef.current) return undefined;
    const element = modelViewerRef.current;
    const handleLoad = () => setModelReady(true);
    const handleError = () => setModelError(true);
    element.addEventListener('load', handleLoad);
    element.addEventListener('error', handleError);
    if (element.loaded) handleLoad();
    return () => {
      element.removeEventListener('load', handleLoad);
      element.removeEventListener('error', handleError);
    };
  }, [modelModuleReady, part.model_3d_url]);

  // Le lecteur GLB n'est chargé que pour les anciens produits qui possèdent déjà un fichier 3D.
  useEffect(() => {
    if (mode !== '3d' || !hasLegacy3d) return undefined;
    let alive = true;
    import('@google/model-viewer')
      .then(() => { if (alive) setModelModuleReady(true); })
      .catch(() => { if (alive) setModelError(true); });
    return () => { alive = false; };
  }, [mode, hasLegacy3d]);

  // Ne précharge que les vues proches de la position actuelle.
  useEffect(() => {
    if (mode !== '360' || frames.length < 2) return undefined;
    const indexes = [-1, 1, 2].map(delta => (frameIndex + delta + frames.length) % frames.length);
    const images = indexes.map(index => {
      const image = new Image();
      image.src = imageSrc(frames[index].image_url);
      return image;
    });
    return () => images.forEach(image => { image.onload = null; image.onerror = null; });
  }, [mode, frameIndex, frames]);

  const stepFrame = amount => {
    if (frames.length < 2) return;
    setFrameLoaded(false);
    setFrameIndex(index => (index + amount + frames.length) % frames.length);
  };

  const handlePhotoPointerDown = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointerMap.current.set(event.pointerId, point);
    if (pointerMap.current.size === 1) {
      dragRef.current = point;
      setDragging(true);
    } else if (pointerMap.current.size === 2) {
      const points = [...pointerMap.current.values()];
      pinchRef.current = { distance: distance(points[0], points[1]), scale: tilt.scale };
      dragRef.current = null;
    }
  };

  const handlePhotoPointerMove = event => {
    if (!pointerMap.current.has(event.pointerId)) return;
    const previous = pointerMap.current.get(event.pointerId);
    const next = { x: event.clientX, y: event.clientY };
    pointerMap.current.set(event.pointerId, next);

    if (pointerMap.current.size >= 2 && pinchRef.current) {
      const points = [...pointerMap.current.values()];
      const nextDistance = distance(points[0], points[1]);
      const ratio = nextDistance / Math.max(1, pinchRef.current.distance);
      setTilt(old => ({ ...old, scale: clamp(pinchRef.current.scale * ratio, 1, 1.85) }));
      return;
    }

    if (!dragRef.current) return;
    const deltaX = next.x - previous.x;
    const deltaY = next.y - previous.y;
    dragRef.current = next;
    // Un seul cliché ne peut pas révéler le dos de la pièce : on incline la photo en perspective.
    setTilt(old => ({
      ...old,
      x: clamp(old.x - deltaY * 0.16, -10, 10),
      y: clamp(old.y + deltaX * 0.2, -16, 16)
    }));
  };

  const finishPhotoPointer = event => {
    pointerMap.current.delete(event.pointerId);
    if (pointerMap.current.size < 2) pinchRef.current = null;
    if (pointerMap.current.size === 0) {
      dragRef.current = null;
      setDragging(false);
      setTilt(old => ({ ...old, x: 0, y: 0 }));
    } else if (pointerMap.current.size === 1) {
      dragRef.current = [...pointerMap.current.values()][0];
    }
  };

  const handlePhotoWheel = event => {
    event.preventDefault();
    const change = event.deltaY < 0 ? 0.08 : -0.08;
    setTilt(old => ({ ...old, scale: clamp(old.scale + change, 1, 1.85) }));
  };

  const selectPhoto = index => {
    setPhotoLoaded(false);
    setPhotoIndex((index + gallery.length) % gallery.length);
    setTilt({ x: 0, y: 0, scale: 1 });
  };

  const tabs = [
    ...(gallery.length ? [
      { id: 'spin3d', label: isArabic ? 'تدوير 3D' : 'Rotation 3D', icon: Rotate3d },
      { id: 'photos', label: isArabic ? 'الصورة' : 'Photo', icon: Images }
    ] : []),
    ...(frames.length ? [{ id: '360', label: isArabic ? 'عرض 360°' : 'Vue 360°', icon: RotateCw }] : []),
    ...(hasLegacy3d ? [{ id: '3d', label: isArabic ? 'نموذج ثلاثي الأبعاد' : 'Modèle 3D', icon: BoxIcon }] : [])
  ];

  if (!tabs.length) return <div className="detail-gallery"><div className="detail-placeholder">DZFAST</div></div>;

  // Pour une photo classique importée depuis l'admin : directement la vue 3D à la main, sans onglets ni boutons.
  const showTabs = tabs.length > 1 && (frames.length > 0 || hasLegacy3d);

  const selectedPhoto = gallery[Math.min(photoIndex, gallery.length - 1)];
  const photoTransform = `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${tilt.scale})`;

  return <section className="product-media" aria-label={isArabic ? `وسائط ${part.name}` : `Médias de ${part.name}`}>
    {showTabs && <div className="media-tabs" role="tablist" aria-label={isArabic ? 'طريقة العرض' : 'Mode de visualisation'}>
      {tabs.map(tab => {
        const Icon = tab.icon;
        return <button key={tab.id} type="button" role="tab" aria-selected={mode === tab.id} className={mode === tab.id ? 'media-tab active' : 'media-tab'} onClick={() => { setMode(tab.id); setModelReady(false); setModelError(false); }}><Icon size={15}/> {tab.label}</button>;
      })}
    </div>}

    {mode === 'spin3d' && selectedPhoto && <div className="media-spin3d-view">
      <div className="media-spin3d-wrap">
        <Photo3DRotator key={selectedPhoto.image_url} photo={selectedPhoto} partName={part.name}/>
        {gallery.length > 1 && <>
          <button className="media-arrow left" type="button" aria-label={isArabic ? 'الصورة السابقة' : 'Photo précédente'} onPointerDown={event => event.stopPropagation()} onClick={() => selectPhoto(photoIndex - 1)}><ChevronLeft/></button>
          <button className="media-arrow right" type="button" aria-label={isArabic ? 'الصورة التالية' : 'Photo suivante'} onPointerDown={event => event.stopPropagation()} onClick={() => selectPhoto(photoIndex + 1)}><ChevronRight/></button>
        </>}
      </div>
      {gallery.length > 1 && <div className="media-thumbnails">{gallery.map((image, index) => <button key={image.id || image.image_url} type="button" className={index === photoIndex ? 'selected' : ''} onClick={() => selectPhoto(index)} aria-label={`${isArabic ? 'عرض الصورة' : 'Afficher la photo'} ${index + 1}`}><img src={imageSrc(image.image_url)} alt="" loading="lazy" decoding="async"/></button>)}</div>}
      <p className="media-helper">{isArabic ? 'دوران ثلاثي الأبعاد مولّد من الصورة: اسحب للتدوير 360°. الوجه الخلفي انعكاس تقديري وليس صورة فعلية لظهر القطعة.' : 'Rotation 3D générée à partir de la photo : glissez pour tourner à 360°. Le volume est simulé (le dos est un miroir, pas la vraie face cachée).'}</p>
    </div>}

    {mode === 'photos' && selectedPhoto && <div className="media-photo-view">
      <div
        className={`media-main-image media-photo-interactive${dragging ? ' is-dragging' : ''}`}
        onPointerDown={handlePhotoPointerDown}
        onPointerMove={handlePhotoPointerMove}
        onPointerUp={finishPhotoPointer}
        onPointerCancel={finishPhotoPointer}
        onLostPointerCapture={finishPhotoPointer}
        onWheel={handlePhotoWheel}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            setTilt(old => ({ ...old, y: clamp(old.y + (event.key === 'ArrowLeft' ? -3 : 3), -16, 16) }));
          } else if (event.key === 'Escape') {
            setTilt({ x: 0, y: 0, scale: 1 });
          }
        }}
        role="group"
        tabIndex={0}
        aria-label={isArabic ? 'اسحب بإصبعك لإمالة صورة القطعة، واستخدم العجلة للتكبير' : 'Faites glisser pour incliner la photo. Utilisez la molette pour zoomer. Utilisez les flèches du clavier pour incliner.'}
      >
        {!photoLoaded && <MediaSkeleton label={isArabic ? 'جارٍ تحميل الصورة...' : 'Chargement de la photo…'}/>}
        <img
          key={selectedPhoto.image_url}
          src={imageSrc(selectedPhoto.image_url)}
          alt={`${part.name} - ${isArabic ? 'صورة المنتج' : 'photo du produit'}`}
          draggable="false"
          decoding="async"
          fetchPriority="high"
          onLoad={() => setPhotoLoaded(true)}
          onError={() => setPhotoLoaded(true)}
          style={{ opacity: photoLoaded ? 1 : 0, transform: photoTransform }}
        />
        <span className="media-photo-hint"><BoxIcon size={14}/> {isArabic ? 'اسحب لاستكشاف الصورة' : 'Glissez pour explorer · Pincez pour zoomer'}</span>
        {gallery.length > 1 && <>
          <button className="media-arrow left" type="button" aria-label={isArabic ? 'الصورة السابقة' : 'Photo précédente'} onPointerDown={event => event.stopPropagation()} onClick={() => selectPhoto(photoIndex - 1)}><ChevronLeft/></button>
          <button className="media-arrow right" type="button" aria-label={isArabic ? 'الصورة التالية' : 'Photo suivante'} onPointerDown={event => event.stopPropagation()} onClick={() => selectPhoto(photoIndex + 1)}><ChevronRight/></button>
        </>}
      </div>
      {gallery.length > 1 && <div className="media-thumbnails">{gallery.map((image, index) => <button key={image.id || image.image_url} type="button" className={index === photoIndex ? 'selected' : ''} onClick={() => selectPhoto(index)} aria-label={`${isArabic ? 'عرض الصورة' : 'Afficher la photo'} ${index + 1}`}><img src={imageSrc(image.image_url)} alt="" loading="lazy" decoding="async"/></button>)}</div>}
      <p className="media-helper">{isArabic ? 'هذا تأثير منظور ثنائي الأبعاد محسّن، وليس نموذجًا ثلاثي الأبعاد حقيقيًا.' : 'Effet de perspective 2.5D sur la photo : il ne reconstitue pas les faces cachées de la pièce.'}</p>
    </div>}

    {mode === '360' && frames.length > 0 && <div className="media-360-view">
      <div className="media-360-stage" onPointerDown={event => { if (event.pointerType === 'mouse' && event.button !== 0) return; dragRef.current = { x: event.clientX, remainder: 0 }; event.currentTarget.setPointerCapture?.(event.pointerId); }} onPointerMove={event => { if (!dragRef.current) return; const delta = event.clientX - dragRef.current.x; dragRef.current.x = event.clientX; dragRef.current.remainder += delta; const steps = Math.trunc(dragRef.current.remainder / 5); if (steps) { dragRef.current.remainder -= steps * 5; stepFrame(-steps); } }} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }} role="img" aria-label={isArabic ? `${part.name}. اسحب أفقياً لتدوير القطعة 360 درجة.` : `${part.name}. Faites glisser horizontalement pour tourner la pièce à 360 degrés.`}>
        {!frameLoaded && <MediaSkeleton label={isArabic ? 'جارٍ تحميل عرض 360°...' : 'Chargement de la vue 360°…'}/>} 
        <img key={frames[frameIndex].image_url} src={imageSrc(frames[frameIndex].image_url)} alt={`${part.name} - vue ${frameIndex + 1} sur ${frames.length}`} draggable="false" decoding="async" onLoad={() => setFrameLoaded(true)} onError={() => setFrameLoaded(true)} style={{ opacity: frameLoaded ? 1 : 0 }}/>
        <span className="media-360-hint"><RotateCw size={14}/> {isArabic ? 'اسحب لتدوير القطعة' : 'Faites glisser pour faire tourner'}</span>
      </div>
    </div>}

    {mode === '3d' && hasLegacy3d && <div className="media-3d-view">
      {(!modelReady || !modelModuleReady) && !modelError && <MediaSkeleton label={isArabic ? 'جارٍ تحميل النموذج ثلاثي الأبعاد...' : 'Chargement du modèle 3D…'}/>} 
      {modelError && <div className="media-3d-error">Le modèle 3D n’a pas pu être chargé. Vérifiez le fichier GLB.</div>}
      {modelModuleReady && <model-viewer ref={modelViewerRef} src={imageSrc(part.model_3d_url)} poster={gallery[0]?.image_url ? imageSrc(gallery[0].image_url) : undefined} alt={`Modèle 3D de ${part.name}`} camera-controls shadow-intensity="1" exposure="1" interaction-prompt="none" loading="lazy" reveal="auto" touch-action="pan-y" style={{ opacity: modelReady ? 1 : 0 }}/>}
      <p className="media-helper">{isArabic ? 'اسحب لتدوير النموذج واضغط بإصبعين للتكبير.' : 'Ancien modèle GLB : faites glisser pour tourner et pincez pour zoomer.'}</p>
    </div>}
  </section>;
}
