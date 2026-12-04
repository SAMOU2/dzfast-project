/**
 * Helpers purs pour le graphique « Montants commandés · 7 derniers jours » du tableau de bord.
 * Garantissent des montants réels en DZD (jamais « 0k » par arrondi) et des dates calendaires exactes.
 */

const pad2 = value => String(value).padStart(2, '0');

export function localDayKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Accepte :
 * - 'YYYY-MM-DD' (renvoyé par DATE_FORMAT MySQL) → inchangé, aucun décalage de fuseau ;
 * - un ISO horodaté ('2026-12-02T23:00:00.000Z' issu d'un minuit local UTC+1) → converti en date locale ;
 * - un objet Date → date locale.
 */
export function normalizeDayKey(value) {
  if (!value) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : localDayKey(value);
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) return localDayKey(parsed);
  return str.slice(0, 10);
}

export function buildSalesDays(rows = [], today = new Date()) {
  const byDay = new Map();
  for (const row of rows || []) {
    const key = normalizeDayKey(row?.day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const previous = byDay.get(key) || { value: 0, ordersCount: 0 };
    byDay.set(key, {
      value: previous.value + Number(row?.revenue || 0),
      ordersCount: previous.ordersCount + Number(row?.orders_count || 0)
    });
  }

  const base = new Date(today);
  if (Number.isNaN(base.getTime())) return [];
  base.setHours(12, 0, 0, 0);
  const todayKey = localDayKey(base);

  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(base);
    date.setDate(base.getDate() - offset);
    const key = localDayKey(date);
    const found = byDay.get(key) || { value: 0, ordersCount: 0 };
    const dayNum = pad2(date.getDate());
    const monthNum = pad2(date.getMonth() + 1);
    days.push({
      key,
      isToday: key === todayKey,
      label: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
      fullLabel: `${date.toLocaleDateString('fr-FR', { weekday: 'long' })} ${dayNum}/${monthNum}/${date.getFullYear()}`,
      value: found.value,
      ordersCount: found.ordersCount
    });
  }
  return days;
}

const NICE_MULTIPLIERS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * Calcule une échelle à 4 intervalles propres (5 graduations entières en DZD) couvrant maxValue.
 * Ex. max = 225 → pas 60 → graduations 240 / 180 / 120 / 60 / 0.
 */
export function niceAxisScale(maxValue) {
  const max = Math.max(0, Number(maxValue) || 0);
  if (max <= 0) return { axisMax: 0, step: 0, ticks: [0, 0, 0, 0, 0] };
  const roughStep = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const multiplier = NICE_MULTIPLIERS.find(m => m >= normalized - 1e-9) || 10;
  const step = Math.max(1, Math.round(multiplier * magnitude));
  const axisMax = step * 4;
  return { axisMax, step, ticks: [4, 3, 2, 1, 0].map(i => i * step) };
}

/** Format compact d'axe en DZD : 240 · 1,6 k · 16 k · 1,2 M (jamais « 0k » pour une valeur > 0). */
export function formatCompactDzd(value) {
  const num = Number(value) || 0;
  if (num === 0) return '0';
  const abs = Math.abs(num);
  if (abs < 1000) return new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 }).format(num);
  const [divisor, suffix] = abs < 1_000_000 ? [1000, ' k'] : [1_000_000, ' M'];
  const scaled = num / divisor;
  const rounded = Math.round(scaled * 10) / 10;
  const text = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 1 }).format(rounded);
  return `${text}${suffix}`;
}
