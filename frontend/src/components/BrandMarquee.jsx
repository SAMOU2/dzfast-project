import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';
import { useLanguage } from '../context/LanguageContext';

// Largeur approximative d'une carte + espace (utilisée uniquement pour calculer le nombre de copies et la vitesse).
const TILE_STEP_PX = 226;
// Au moins 9 cartes par moitié (~2034 px) : même avec 2 ou 3 marques et un écran 1920 px, aucune coupure ni vide.
const MIN_TILES_PER_HALF = 9;
// Défilement lent type bandeau publicitaire (~42 px/s).
const PIXELS_PER_SECOND = 42;

/**
 * Bandeau publicitaire des marques : logos seuls, défilant lentement de droite à gauche en boucle continue.
 * - Deux moitiés strictement identiques + translateX(-50%) = boucle parfaitement raccordée.
 * - Pause au survol / focus clavier pour laisser cliquer tranquillement.
 * - Seule la 1re occurrence de chaque marque est focusable / lue par un lecteur d'écran.
 * - `prefers-reduced-motion` : animation désactivée, clones masqués, défilement horizontal manuel.
 */
export default function BrandMarquee({ brands = [] }) {
  const { isArabic } = useLanguage();

  const { tilesPerHalf, durationSeconds } = useMemo(() => {
    const count = brands.length;
    if (!count) return { tilesPerHalf: 0, durationSeconds: 40 };
    const copies = Math.max(1, Math.ceil(MIN_TILES_PER_HALF / count));
    const total = copies * count;
    const duration = Math.max(30, Math.round((total * TILE_STEP_PX) / PIXELS_PER_SECOND));
    return { tilesPerHalf: total, durationSeconds: duration };
  }, [brands.length]);

  if (!brands.length) return null;

  const renderTile = (brand, copyIndex, key) => {
    const isDuplicate = copyIndex > 0;
    const label = `${isArabic ? 'عرض قطع' : 'Voir les pièces'} ${brand.name}`;
    return (
      <Link
        key={key}
        to={`/marque/${brand.id}`}
        className={`brand-showcase-tile brand-marquee-tile${isDuplicate ? ' is-repeat' : ''}`}
        title={brand.name}
        aria-label={isDuplicate ? undefined : label}
        aria-hidden={isDuplicate || undefined}
        tabIndex={isDuplicate ? -1 : undefined}
      >
        <BrandLogo
          brand={brand}
          className="brand-showcase-img"
          fallbackClassName="brand-showcase-fallback"
          fallbackText={brand.name}
        />
      </Link>
    );
  };

  const firstGroup = [];
  for (let copy = 0; copy < tilesPerHalf / brands.length; copy += 1) {
    brands.forEach((brand, index) => firstGroup.push(renderTile(brand, copy, `a-${copy}-${brand.id ?? index}`)));
  }

  return (
    <div className="container">
      <div
        className="brand-marquee"
        role="region"
        aria-label={isArabic ? 'شريط العلامات التجارية' : 'Bandeau défilant des marques'}
        style={{ '--brand-marquee-duration': `${durationSeconds}s` }}
      >
        <div className="brand-marquee-track">
          <div className="brand-marquee-group">{firstGroup}</div>
          <div className="brand-marquee-group is-clone" aria-hidden="true">
            {brands.length > 0 && Array.from({ length: tilesPerHalf }, (_, i) => {
              const brand = brands[i % brands.length];
              return (
                <Link
                  key={`b-${i}-${brand.id ?? i}`}
                  to={`/marque/${brand.id}`}
                  className="brand-showcase-tile brand-marquee-tile is-repeat"
                  tabIndex={-1}
                >
                  <BrandLogo
                    brand={brand}
                    className="brand-showcase-img"
                    fallbackClassName="brand-showcase-fallback"
                    fallbackText={brand.name}
                  />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
