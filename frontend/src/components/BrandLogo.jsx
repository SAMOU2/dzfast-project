import { useEffect, useState } from 'react';
import { resolveBrandLogo } from '../utils/brandLogos';

/** Affiche le vrai logo d'une marque, avec repli monogramme si aucun logo n'est disponible ou lisible. */
export default function BrandLogo({ brand, className = 'brand-logo-img', fallbackClassName = 'brand-logo-fallback', fallbackText = '' }) {
  const name = String(brand?.name || '').trim();
  const src = resolveBrandLogo(brand);
  const [failedSrc, setFailedSrc] = useState('');

  useEffect(() => { setFailedSrc(''); }, [src]);

  if (!src || failedSrc === src) {
    return <span className={fallbackClassName} aria-hidden="true">{fallbackText || (name[0] || 'D').toUpperCase()}</span>;
  }

  return (
    <img
      src={src}
      alt={name ? `Logo ${name}` : 'Logo de la marque'}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}
