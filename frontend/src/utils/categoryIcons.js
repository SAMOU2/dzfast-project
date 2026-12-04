import { imageSrc } from '../api';

export const CATEGORY_PRESET_PREFIX = 'preset:';

/**
 * Icônes vectorielles prédéfinies pour les catégories de pièces détachées.
 * Aucun appel externe : rendues en SVG `currentColor` (teinte automatique rouge/blanc selon le contexte).
 */
export const CATEGORY_ICON_PRESETS = [
  { slug: 'screen', name: 'Afficheur', nameAr: 'الشاشة', keys: ['afficheur', 'ecran', 'lcd', 'oled', 'display', 'screen', 'vitretactile', 'tactile', 'pantalla', 'شاشة'] },
  { slug: 'battery', name: 'Batterie', nameAr: 'البطارية', keys: ['batterie', 'battery', 'accu', 'بطارية'] },
  { slug: 'camera', name: 'Caméra', nameAr: 'الكاميرا', keys: ['camera', 'appareilphoto', 'webcam', 'كاميرا'] },
  { slug: 'camera-lens', name: 'Lentille caméra', nameAr: 'عدسة الكاميرا', keys: ['lentille', 'lens', 'vitrecamera', 'protectioncamera', 'objectif'] },
  { slug: 'charging-port', name: 'Connecteur de charge', nameAr: 'منفذ الشحن', keys: ['connecteurdecharge', 'connecteur', 'portdecharge', 'chargeur', 'charging', 'dock', 'usb', 'typec', 'micro usb', 'شحن'] },
  { slug: 'sim-tray', name: 'Tiroir SIM', nameAr: 'درج الشريحة', keys: ['tiroirsim', 'tiroir', 'simtray', 'sim', 'cartesim', 'درج'] },
  { slug: 'speaker', name: 'Haut-parleur', nameAr: 'مكبر الصوت', keys: ['hautparleur', 'speaker', 'ecouteur', 'buzzer', 'audio', 'son', 'مكبر'] },
  { slug: 'microphone', name: 'Microphone', nameAr: 'الميكروفون', keys: ['microphone', 'micro', 'mic'] },
  { slug: 'flex-cable', name: 'Nappe / Flex', nameAr: 'كابل فلات', keys: ['nappe', 'flex', 'flat', 'ribbon', 'cable'] },
  { slug: 'back-cover', name: 'Vitre arrière / Coque', nameAr: 'الغطاء الخلفي', keys: ['vitrearriere', 'coque', 'cache', 'arriere', 'backcover', 'housing', 'chassis', 'frame', 'dos', 'ظهر'] },
  { slug: 'motherboard', name: 'Carte mère / IC', nameAr: 'اللوحة الأم', keys: ['cartemere', 'motherboard', 'cpu', 'pcb', 'puce', 'ic', 'composant'] },
  { slug: 'vibrator', name: 'Vibreur', nameAr: 'موتور الاهتزاز', keys: ['vibreur', 'vibrator', 'vibration', 'taptic', 'moteur'] },
  { slug: 'buttons', name: 'Boutons Power / Volume', nameAr: 'أزرار التشغيل والصوت', keys: ['bouton', 'boutons', 'power', 'volume', 'onoff', 'touche', 'button'] },
  { slug: 'tools', name: 'Outils & Adhésifs', nameAr: 'أدوات ولاصق', keys: ['outil', 'outils', 'tool', 'tournevis', 'adhesif', 'colle', 'sticker', 'accessoire', 'accessoires'] },
  { slug: 'other', name: 'Autre pièce', nameAr: 'قطعة أخرى', keys: ['autre', 'divers', 'piece'] }
];

const presetBySlug = new Map(CATEGORY_ICON_PRESETS.map(preset => [preset.slug, preset]));

function normalizeWords(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

function compactKey(value) {
  return normalizeWords(value).replace(/\s+/g, '');
}

// Clés > 3 caractères triées de la plus longue à la plus courte pour éviter les chevauchements
// (ex. « vitrecamera » doit choisir Lentille caméra avant Caméra ; « tiroirsim » avant SIM).
const COMPOUND_KEYS = new Set([
  'vitrecamera', 'protectioncamera', 'vitrearriere', 'tiroirsim', 'connecteurdecharge',
  'portdecharge', 'appareilphoto', 'vitretactile', 'hautparleur', 'cartemere'
]);

const allEntries = CATEGORY_ICON_PRESETS
  .filter(preset => preset.slug !== 'other')
  .flatMap(preset => preset.keys.map(key => ({ key: compactKey(key), preset })))
  .filter(entry => entry.key.length > 3 && !/[\u0600-\u06ff]/.test(entry.key));

const compoundKeys = allEntries.filter(entry => COMPOUND_KEYS.has(entry.key)).sort((a, b) => b.key.length - a.key.length);
const substringKeys = allEntries.sort((a, b) => b.key.length - a.key.length);

const exactWordKeys = new Map(
  CATEGORY_ICON_PRESETS.flatMap(preset => preset.keys.map(key => [compactKey(key), preset]))
);

/**
 * Détecte l'icône prédéfinie la plus pertinente à partir du nom (ou slug) de la catégorie.
 * Les clés courtes (≤ 3 car. : sim, lcd, ic, mic…) ne sont comparées qu'en mot entier pour
 * éviter les faux positifs (ex. « ic » contenu dans « afficheur »).
 */
export function matchCategoryIconPreset(name) {
  const normalized = normalizeWords(name);
  if (!normalized) return null;
  const compact = normalized.replace(/\s+/g, '');
  if (exactWordKeys.has(compact)) return exactWordKeys.get(compact);
  const words = normalized.split(' ');
  for (const word of words) {
    if (exactWordKeys.has(word)) {
      const candidate = exactWordKeys.get(word);
      // Un mot arabe ou court explicite (« شاشة », « lcd ») est déjà discriminant.
      if (word.length <= 3 || /[\u0600-\u06ff]/.test(word)) return candidate;
    }
  }
  // 1. Expressions composées explicites (« vitre caméra » ≠ « caméra arrière » ≠ « vitre arrière »).
  const compoundHit = compoundKeys.find(entry => compact.includes(entry.key));
  if (compoundHit) return compoundHit.preset;
  // 2. En français, le nom principal ouvre généralement le libellé : « Caméra arrière » → caméra, « Nappe power » → nappe.
  const firstWordPreset = exactWordKeys.get(words[0]);
  if (firstWordPreset && firstWordPreset.slug !== 'other') return firstWordPreset;
  // 3. Sous-chaîne la plus longue dans le reste du libellé (« Pièce batterie externe » → batterie).
  const hit = substringKeys.find(entry => compact.includes(entry.key));
  return hit ? hit.preset : null;
}

export function getCategoryIconPreset(slug) {
  return presetBySlug.get(String(slug || '')) || null;
}

export const FALLBACK_CATEGORY_PRESET = presetBySlug.get('other');

/**
 * Résolution de l'icône d'une catégorie :
 * 1. preset choisi explicitement (`preset:<slug>`)
 * 2. image personnalisée existante (`/uploads/...` ou `https://...`)
 * 3. détection automatique d'après le nom
 * 4. icône générique « Autre pièce » (plus jamais de caractère « ◌ »).
 */
export function resolveCategoryIcon(category) {
  const raw = String(category?.icon_url || '').trim();
  if (raw.startsWith(CATEGORY_PRESET_PREFIX)) {
    const preset = getCategoryIconPreset(raw.slice(CATEGORY_PRESET_PREFIX.length));
    if (preset) return { kind: 'preset', preset };
  } else if (raw) {
    return { kind: 'image', src: imageSrc(raw) };
  }
  const matched = matchCategoryIconPreset(category?.name) || matchCategoryIconPreset(category?.slug);
  return { kind: 'preset', preset: matched || FALLBACK_CATEGORY_PRESET, auto: !matched };
}
