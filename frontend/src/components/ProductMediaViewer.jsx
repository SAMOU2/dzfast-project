import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { imageSrc } from '../api';
import { useLanguage } from '../context/LanguageContext';
import Photo3DRotator from './Photo3DRotator';

function MediaSkeleton({ label = 'Chargement...' }) {
  return <div className="media-loading-skeleton" role="status" aria-live="polite" aria-label={label}>
    <div className="skeleton-bars"><span/><span/><span/></div>
    <div className="skeleton-loading-label">{label}</div>
  </div>;
}

/**
 * Aucun onglet ni bouton de changement de vue sur AUCUNE pièce :
 * la meilleure vue interactive disponible s'affiche directement et se manipule à la main.
 * Priorité : modèle GLB existant > vraies vues 360° > rotation 3D générée depuis la photo.
 */
const resolveMode = ({ hasLegacy3d, hasFrames, hasPhotos, modelError, frameError }) => {
  if (hasLegacy3d && (!modelError || (!hasFrames && !hasPhotos))) return '3d';
  // Une séquence 360° exige au moins 2 vues valides ; si une vue est cassée, la photo principale prend le relais.
  if (hasFrames && (!frameError || !hasPhotos)) return '360';
  if (hasPhotos) return 'spin3d';
  if (hasFrames) return '360';
  return 'empty';
};

export default function ProductMediaViewer({ part }) {
  const gallery = part.images || [];
  const frames = part.images360 || [];
  const hasLegacy3d = Boolean(part.model_3d_url);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [frameIndex, setFrameIndex] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [hasDragged360, setHasDragged360] = useState(false);
  const [frameError, setFrameError] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [modelModuleReady, setModelModuleReady] = useState(false);
  const drag360Ref = useRef(null);
  const modelViewerRef = useRef(null);
  const { isArabic } = useLanguage();

  const mode = resolveMode({
    hasLegacy3d,
    hasFrames: frames.length >= 2,
    hasPhotos: gallery.length > 0,
    modelError,
    frameError
  });

  useEffect(() => {
    setPhotoIndex(0);
    setFrameIndex(0);
    setFrameLoaded(false);
    setHasDragged360(false);
    setFrameError(false);
    setModelReady(false);
    setModelError(false);
    setModelModuleReady(false);
    drag360Ref.current = null;
  }, [part.id, part.model_3d_url]);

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
    if (mode !== '3d' || !hasLegacy3d || modelModuleReady) return undefined;
    let alive = true;
    import('@google/model-viewer')
      .then(() => { if (alive) setModelModuleReady(true); })
      .catch(() => { if (alive) setModelError(true); });
    return () => { alive = false; };
  }, [mode, hasLegacy3d, modelModuleReady]);

  // Ne précharge que les vues 360° proches de la position actuelle.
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

  const handle360PointerDown = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    drag360Ref.current = { x: event.clientX, remainder: 0 };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handle360PointerMove = event => {
    const drag = drag360Ref.current;
    if (!drag) return;
    const delta = event.clientX - drag.x;
    drag.x = event.clientX;
    drag.remainder += delta;
    const steps = Math.trunc(drag.remainder / 5);
    if (steps) {
      drag.remainder -= steps * 5;
      setHasDragged360(true);
      stepFrame(-steps);
    }
  };

  const finish360Pointer = () => { drag360Ref.current = null; };

  const selectPhoto = index => {
    setPhotoIndex((index + gallery.length) % gallery.length);
  };

  if (mode === 'empty') {
    return <div className="detail-gallery"><div className="detail-placeholder">DZFAST</div></div>;
  }

  const selectedPhoto = gallery[Math.min(photoIndex, gallery.length - 1)];
  const currentFrame = frames[Math.min(frameIndex, frames.length - 1)];

  return <section className="product-media" aria-label={isArabic ? `وسائط ${part.name}` : `Médias de ${part.name}`}>
    {mode === 'spin3d' && selectedPhoto && <div className="media-spin3d-view">
      <div className="media-spin3d-wrap">
        <Photo3DRotator key={selectedPhoto.image_url} photo={selectedPhoto} partName={part.name}/>
        {gallery.length > 1 && <>
          <button className="media-arrow left" type="button" aria-label={isArabic ? 'الصورة السابقة' : 'Photo précédente'} onPointerDown={event => event.stopPropagation()} onClick={() => selectPhoto(photoIndex - 1)}><ChevronLeft/></button>
          <button className="media-arrow right" type="button" aria-label={isArabic ? 'الصورة التالية' : 'Photo suivante'} onPointerDown={event => event.stopPropagation()} onClick={() => selectPhoto(photoIndex + 1)}><ChevronRight/></button>
        </>}
      </div>
      {gallery.length > 1 && <div className="media-thumbnails">{gallery.map((image, index) => <button key={image.id || image.image_url} type="button" className={index === photoIndex ? 'selected' : ''} onClick={() => selectPhoto(index)} aria-label={`${isArabic ? 'عرض الصورة' : 'Afficher la photo'} ${index + 1}`}><img src={imageSrc(image.image_url)} alt="" loading="lazy" decoding="async"/></button>)}</div>}
    </div>}

    {mode === '360' && currentFrame && <div className="media-360-view">
      <div
        className="media-360-stage"
        onPointerDown={handle360PointerDown}
        onPointerMove={handle360PointerMove}
        onPointerUp={finish360Pointer}
        onPointerCancel={finish360Pointer}
        onLostPointerCapture={finish360Pointer}
        role="img"
        aria-label={isArabic ? `${part.name}. اسحب أفقياً لتدوير القطعة 360 درجة.` : `${part.name}. Faites glisser horizontalement pour tourner la pièce à 360 degrés.`}
      >
        {!frameLoaded && !frameError && <MediaSkeleton label={isArabic ? 'جارٍ تحميل عرض 360°...' : 'Chargement de la vue 360°…'}/>}
        {frameError ? <div className="detail-placeholder">DZFAST</div> : <img key={currentFrame.image_url} src={imageSrc(currentFrame.image_url)} alt={`${part.name} - vue ${frameIndex + 1} sur ${frames.length}`} draggable="false" decoding="async" onLoad={() => setFrameLoaded(true)} onError={() => { setFrameLoaded(true); setFrameError(true); }} style={{ opacity: frameLoaded ? 1 : 0 }}/>}
        {!frameError && !hasDragged360 && <span className="media-photo-hint media-360-hint"><RotateCw size={14}/> {isArabic ? 'اسحب باليد لتدوير القطعة' : 'Glissez à la main pour tourner à 360°'}</span>}
      </div>
    </div>}

    {mode === '3d' && hasLegacy3d && <div className="media-3d-view">
      {(!modelReady || !modelModuleReady) && !modelError && <MediaSkeleton label={isArabic ? 'جارٍ تحميل النموذج ثلاثي الأبعاد...' : 'Chargement du modèle 3D…'}/>}
      {modelError && <div className="media-3d-error">Le modèle 3D n’a pas pu être chargé. Vérifiez le fichier GLB.</div>}
      {modelModuleReady && <model-viewer ref={modelViewerRef} src={imageSrc(part.model_3d_url)} poster={gallery[0]?.image_url ? imageSrc(gallery[0].image_url) : undefined} alt={`Modèle 3D de ${part.name}`} camera-controls shadow-intensity="1" exposure="1" interaction-prompt="none" loading="lazy" reveal="auto" touch-action="pan-y" style={{ opacity: modelReady ? 1 : 0 }}/>}
    </div>}
  </section>;
}
