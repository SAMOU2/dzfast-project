import { useEffect, useState } from 'react';
import {
  Aperture, BatteryCharging, Camera, Cpu, Layers, Mic, Puzzle,
  Smartphone, Usb, Vibrate, Volume2, Wrench
} from 'lucide-react';
import { FALLBACK_CATEGORY_PRESET, matchCategoryIconPreset, resolveCategoryIcon } from '../utils/categoryIcons';

const LUCIDE_BY_SLUG = {
  screen: Smartphone,
  battery: BatteryCharging,
  camera: Camera,
  'camera-lens': Aperture,
  'charging-port': Usb,
  speaker: Volume2,
  microphone: Mic,
  'back-cover': Layers,
  motherboard: Cpu,
  vibrator: Vibrate,
  tools: Wrench,
  other: Puzzle
};

/** Pictogrammes métier dessinés sur mesure (grille 24×24, `currentColor`) quand Lucide n'a pas la pièce exacte. */
function CustomPartSvg({ slug, size, strokeWidth }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    focusable: 'false'
  };
  if (slug === 'sim-tray') {
    return (
      <svg {...common}>
        <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
        <circle cx="6" cy="12" r="1" />
        <path d="M11 9.5h5l2 2.5-2 2.5h-5l-2-2.5z" />
      </svg>
    );
  }
  if (slug === 'flex-cable') {
    return (
      <svg {...common}>
        <path d="M4 5h4v5H4zM16 14h4v5h-4z" />
        <path d="M8 6.5h5a3 3 0 0 1 3 3v4.5M8 9h4a3 3 0 0 1 3 3v2" />
        <path d="M5.5 5v5M6.8 5v5M17.2 14v5M18.5 14v5" strokeWidth={Math.max(1, strokeWidth * 0.55)} />
      </svg>
    );
  }
  if (slug === 'buttons') {
    return (
      <svg {...common}>
        <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
        <path d="M17 6h2.5v3.5H17M17 11.5h2.5v5H17M4.5 9H7v3H4.5" />
      </svg>
    );
  }
  return null;
}

/**
 * Icône d'une catégorie de pièces : SVG vectoriel prédéfini (teinté `currentColor`),
 * image personnalisée si fournie (avec repli automatique sur le preset si l'image échoue).
 */
export default function CategoryIcon({ category, presetSlug = '', size = 22, strokeWidth = 1.8, className = '' }) {
  const resolved = presetSlug
    ? { kind: 'preset', preset: resolveCategoryIcon({ icon_url: `preset:${presetSlug}` }).preset || FALLBACK_CATEGORY_PRESET }
    : resolveCategoryIcon(category);
  const [failedSrc, setFailedSrc] = useState('');

  useEffect(() => { setFailedSrc(''); }, [resolved.kind === 'image' ? resolved.src : '']);

  if (resolved.kind === 'image' && failedSrc !== resolved.src) {
    return (
      <img
        src={resolved.src}
        alt=""
        aria-hidden="true"
        className={`category-icon-img${className ? ` ${className}` : ''}`}
        style={{ width: size, height: size }}
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(resolved.src)}
      />
    );
  }

  const preset = resolved.kind === 'preset'
    ? resolved.preset
    : matchCategoryIconPreset(category?.name) || FALLBACK_CATEGORY_PRESET;
  const LucideIcon = LUCIDE_BY_SLUG[preset.slug];
  const cls = `category-icon-svg${className ? ` ${className}` : ''}`;

  if (LucideIcon) {
    return <LucideIcon size={size} strokeWidth={strokeWidth} className={cls} aria-hidden="true" focusable="false" />;
  }
  return (
    <span className={`category-icon-custom ${cls}`} style={{ display: 'inline-flex', width: size, height: size }}>
      <CustomPartSvg slug={preset.slug} size={size} strokeWidth={strokeWidth} />
    </span>
  );
}
