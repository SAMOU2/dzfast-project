import { imageSrc } from '../api';

export const PRESET_PREFIX = 'preset:';

// Logos vectoriels locaux dans public/brand-logos/<slug>.svg (aucun appel externe).
export const BRAND_PRESETS = [
  { slug: 'apple', name: 'Apple', keys: ['apple'] },
  { slug: 'samsung', name: 'Samsung', keys: ['samsung'] },
  { slug: 'xiaomi', name: 'Xiaomi', keys: ['xiaomi'] },
  { slug: 'oppo', name: 'Oppo', keys: ['oppo'] },
  { slug: 'infinix', name: 'Infinix', keys: ['infinix'] },
  { slug: 'itel', name: 'Itel', keys: ['itel'] },
  { slug: 'tecno', name: 'Tecno', keys: ['tecno'] },
  { slug: 'huawei', name: 'Huawei', keys: ['huawei'] },
  { slug: 'honor', name: 'Honor', keys: ['honor', 'huaweihonor'] },
  { slug: 'realme', name: 'Realme', keys: ['realme', 'opporealme'] },
  { slug: 'vivo', name: 'Vivo', keys: ['vivo'] },
  { slug: 'nokia', name: 'Nokia', keys: ['nokia', 'hmdnokia'] },
  { slug: 'oneplus', name: 'OnePlus', keys: ['oneplus', '1plus'] },
  { slug: 'redmi', name: 'Redmi', keys: ['redmi', 'xiaomiredmi'] },
  { slug: 'poco', name: 'Poco', keys: ['poco', 'xiaomipoco', 'pocophone'] },
  { slug: 'zte', name: 'ZTE', keys: ['zte'] },
  { slug: 'motorola', name: 'Motorola', keys: ['motorola', 'moto'] },
  { slug: 'pixel', name: 'Google Pixel', keys: ['googlepixel', 'pixel', 'google'] },
  { slug: 'nothing', name: 'Nothing', keys: ['nothing', 'nothingphone'] },
  { slug: 'tcl', name: 'TCL', keys: ['tcl'] },
  { slug: 'condor', name: 'Condor', keys: ['condor'] },
  { slug: 'iris', name: 'Iris', keys: ['iris'] },
  { slug: 'sony', name: 'Sony', keys: ['sony', 'sonyxperia'] }
];

const presetBySlug = new Map(BRAND_PRESETS.map(preset => [preset.slug, preset]));
const presetByKey = new Map(BRAND_PRESETS.flatMap(preset => preset.keys.map(key => [key, preset])));

export function compactBrandKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function matchBrandPreset(name) {
  return presetByKey.get(compactBrandKey(name)) || null;
}

export function getPresetBySlug(slug) {
  return presetBySlug.get(String(slug || '')) || null;
}

export function presetLogoSrc(slug) {
  return `/brand-logos/${slug}.svg`;
}

export function isCustomUploadedLogo(logoUrl) {
  return String(logoUrl || '').startsWith('/uploads/');
}

/**
 * Résout le logo d'une marque :
 * 1. preset choisi explicitement (preset:<slug>)
 * 2. logo personnalisé importé (/uploads/...) ou URL https
 * 3. détection automatique par le nom de la marque
 * 4. '' si inconnue → l'appelant affiche un monogramme.
 */
export function resolveBrandLogo(brand) {
  const logoUrl = String(brand?.logo_url || '').trim();
  if (logoUrl.startsWith(PRESET_PREFIX)) {
    const preset = getPresetBySlug(logoUrl.slice(PRESET_PREFIX.length));
    if (preset) return presetLogoSrc(preset.slug);
  } else if (logoUrl) {
    return imageSrc(logoUrl);
  }
  const matched = matchBrandPreset(brand?.name || brand?.slug);
  return matched ? presetLogoSrc(matched.slug) : '';
}
