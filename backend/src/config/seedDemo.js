import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pool from './db.js';
import { uploadDir } from './paths.js';
import { LOW_STOCK_THRESHOLD } from './constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEMO_ASSETS_DIR = path.join(__dirname, 'demo-assets');

/**
 * Peuplement de démonstration DZFAST — 100 % non destructif et idempotent.
 *
 * Garanties :
 *  - ne supprime ni ne vide AUCUNE table, ne touche jamais à `admins` ;
 *  - conserve les logos de marques, icônes de catégories et tarifs de livraison déjà configurés ;
 *  - peut être relancé autant de fois que nécessaire sans créer de doublons ;
 *  - recalcule le stock des pièces de démo = stock initial − toutes les commandes non annulées
 *    (commandes de démo ET commandes réellement passées sur la boutique).
 */

// Frais réalistes (DZD) appliqués UNIQUEMENT si home_fee ET stopdesk_fee sont encore à 0.
const WILAYA_RATES = [
  ['01', 'Adrar', 1400, 950], ['02', 'Chlef', 800, 450], ['03', 'Laghouat', 950, 600], ['04', 'Oum El Bouaghi', 850, 500],
  ['05', 'Batna', 850, 500], ['06', 'Béjaïa', 800, 450], ['07', 'Biskra', 950, 600], ['08', 'Béchar', 1200, 800],
  ['09', 'Blida', 650, 400], ['10', 'Bouira', 800, 450], ['11', 'Tamanrasset', 1600, 1100], ['12', 'Tébessa', 900, 550],
  ['13', 'Tlemcen', 850, 500], ['14', 'Tiaret', 850, 500], ['15', 'Tizi Ouzou', 750, 450], ['16', 'Alger', 600, 400],
  ['17', 'Djelfa', 950, 600], ['18', 'Jijel', 800, 450], ['19', 'Sétif', 750, 450], ['20', 'Saïda', 850, 500],
  ['21', 'Skikda', 800, 450], ['22', 'Sidi Bel Abbès', 850, 500], ['23', 'Annaba', 800, 450], ['24', 'Guelma', 850, 500],
  ['25', 'Constantine', 800, 450], ['26', 'Médéa', 800, 450], ['27', 'Mostaganem', 800, 450], ['28', "M'Sila", 900, 550],
  ['29', 'Mascara', 850, 500], ['30', 'Ouargla', 1100, 750], ['31', 'Oran', 750, 450], ['32', 'El Bayadh', 1100, 750],
  ['33', 'Illizi', 1600, 1100], ['34', 'Bordj Bou Arréridj', 800, 450], ['35', 'Boumerdès', 650, 400], ['36', 'El Tarf', 900, 550],
  ['37', 'Tindouf', 1600, 1100], ['38', 'Tissemsilt', 850, 500], ['39', 'El Oued', 1000, 650], ['40', 'Khenchela', 900, 550],
  ['41', 'Souk Ahras', 900, 550], ['42', 'Tipaza', 650, 400], ['43', 'Mila', 800, 450], ['44', 'Aïn Defla', 800, 450],
  ['45', 'Naâma', 1100, 750], ['46', 'Aïn Témouchent', 850, 500], ['47', 'Ghardaïa', 1000, 650], ['48', 'Relizane', 850, 500],
  ['49', 'Timimoun', 1400, 950], ['50', 'Bordj Badji Mokhtar', 1600, 1100], ['51', 'Ouled Djellal', 950, 600],
  ['52', 'Béni Abbès', 1300, 900], ['53', 'In Salah', 1500, 1000], ['54', 'In Guezzam', 1600, 1100],
  ['55', 'Touggourt', 1100, 750], ['56', 'Djanet', 1600, 1100], ['57', "El M'Ghair", 1000, 650], ['58', 'El Meniaa', 1200, 800]
];

const BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'Poco', 'Oppo', 'Infinix', 'Tecno'];

const MODELS = {
  Apple: ['iPhone 11', 'iPhone 12', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 14', 'iPhone 15'],
  Samsung: ['Galaxy A12', 'Galaxy A14', 'Galaxy A32', 'Galaxy A52', 'Galaxy A54', 'Galaxy S21'],
  Xiaomi: ['Mi 11 Lite', 'Xiaomi 12T'],
  Redmi: ['Note 10', 'Note 11', 'Note 12', '13C'],
  Poco: ['X3 Pro', 'F5'],
  Oppo: ['A54', 'A78', 'Reno 8'],
  Infinix: ['Hot 30', 'Note 30'],
  Tecno: ['Spark 10 Pro', 'Camon 20']
};

const CATEGORIES = [
  { name: 'Afficheur', preset: 'screen' },
  { name: 'Batterie', preset: 'battery' },
  { name: 'Caméra', preset: 'camera' },
  { name: 'Tiroir SIM', preset: 'sim-tray' },
  { name: 'Connecteur de charge', preset: 'charging-port' },
  { name: 'Haut-parleur', preset: 'speaker' },
  { name: 'Vitre arrière', preset: 'back-cover' },
  { name: 'Nappe / Flex', preset: 'flex-cable' },
  { name: 'Vibreur', preset: 'vibrator' }
];

const DESCRIPTIONS = {
  'screen-oled': grade => `Dalle ${grade} assemblée avec vitre tactile et nappe d'interconnexion. Luminosité stable, contraste profond et tactile multipoint vérifié sur banc de test avant expédition. Châssis aligné au millimètre pour un clipsage propre sans jour.\n\nConseil atelier : testez toujours l'afficheur à blanc (tactile, Face ID / capteur de proximité et True Tone si supporté) avant de retirer les films de protection et de poser l'adhésif de châssis.`,
  'screen-ips': grade => `Bloc écran complet ${grade} (LCD + vitre tactile pré-assemblés sur châssis). Couleurs homogènes, sans tache ni rétroéclairage défectueux, connecteur FPC contrôlé.\n\nCompatible uniquement avec la référence exacte indiquée. Déconnectez la batterie avant toute manipulation et testez l'écran avant collage définitif.`,
  battery: grade => `Batterie Li-ion ${grade} 0 cycle, équipée d'une carte de protection BMS contre la surcharge, la surchauffe et les courts-circuits. Capacité nominale conforme aux spécifications d'origine pour retrouver une autonomie stable au quotidien.\n\nAutocollants de fixation non inclus sauf mention. Vérifiez le cycle de charge complet lors des 3 premières recharges.`,
  'camera-rear': grade => `Module caméra arrière ${grade} avec stabilisation et nappe FPC d'origine. Mise au point rapide, couleurs fidèles et lentilles protégées sous film anti-poussière.\n\nManipulez le module dans un environnement propre : toute poussière sur le capteur ou la lentille interne sera visible sur les photos.`,
  'charging-port': grade => `Connecteur de charge ${grade} soudé sur carte fille / nappe complète incluant le microphone principal et les contacts d'antenne. Charge rapide, transfert de données et appels testés.\n\nVérifiez la révision exacte de la carte fille avant commande (références sur le PCB d'origine).`,
  'sim-tray': () => `Tiroir double nano-SIM de remplacement avec joint d'étanchéité et outil éjecteur inclus. Finition mate assortie au châssis, coulissement fluide sans accroc.\n\nVérifiez la disposition simple / double SIM de votre version avant montage.`,
  speaker: grade => `Module haut-parleur sonnerie / mains-libres ${grade} sur support d'origine avec contacts dorés et grille acoustique. Restitue un volume clair sans saturation ni grésillement.\n\nContrôlez l'étanchéité des joints du boîtier haut-parleur lors du remontage.`,
  'back-cover': () => `Vitre arrière / cache batterie avec lentilles de caméra pré-installées et contour usiné avec précision. Dégradé de couleur fidèle à la finition d'origine, résistant aux rayures courantes.\n\nChauffage à air chaud recommandé (80–90 °C) pour décoller l'ancienne vitre sans abîmer le châssis ni la bobine NFC.`,
  'flex-cable': grade => `Nappe d'interconnexion ${grade} (boutons power / volume et contacts associés). Connecteurs FPC renforcés, pistes souples testées à la continuité.\n\nNe pliez jamais la nappe à angle vif et mettez l'appareil hors tension avant de clipser le connecteur sur la carte mère.`,
  vibrator: grade => `Moteur de vibration linéaire haptique ${grade} avec nappe de connexion. Retour haptique franc et silencieux, identique au ressenti d'origine pour le clavier et les notifications.`
};

// ageDays : ancienneté simulée de mise en ligne. baseStock : stock de départ avant commandes.
const PARTS = [
  // Apple
  { key: 'ip13pro-oled', brand: 'Apple', model: 'iPhone 13 Pro', cat: 'Afficheur', asset: 'screen-oled', grade: 'OLED Soft GX', name: 'Écran OLED Soft GX iPhone 13 Pro', price: 24500, baseStock: 12, ageDays: 1 },
  { key: 'ip11-lcd', brand: 'Apple', model: 'iPhone 11', cat: 'Afficheur', asset: 'screen-oled', grade: 'Incell JK HD+', name: 'Écran Incell JK iPhone 11 (avec châssis)', price: 5800, baseStock: 22, ageDays: 3 },
  { key: 'ip13-oled', brand: 'Apple', model: 'iPhone 13', cat: 'Afficheur', asset: 'screen-oled', grade: 'OLED Hard', name: 'Écran OLED iPhone 13', price: 16500, baseStock: 9, ageDays: 35 },
  { key: 'ip12-bat', brand: 'Apple', model: 'iPhone 12', cat: 'Batterie', asset: 'battery', grade: 'haute capacité 2815 mAh', name: 'Batterie iPhone 12 / 12 Pro 2815 mAh (0 cycle)', price: 2200, baseStock: 7, ageDays: 2 },
  { key: 'ip11-bat', brand: 'Apple', model: 'iPhone 11', cat: 'Batterie', asset: 'battery', grade: 'premium 3110 mAh', name: 'Batterie iPhone 11 3110 mAh (0 cycle)', price: 1900, baseStock: 30, ageDays: 41 },
  { key: 'ip13pro-cam', brand: 'Apple', model: 'iPhone 13 Pro', cat: 'Caméra', asset: 'camera-rear', grade: 'original reconditionné', name: 'Caméra arrière triple iPhone 13 Pro', price: 8900, baseStock: 5, ageDays: 4 },
  { key: 'ip14-back', brand: 'Apple', model: 'iPhone 14', cat: 'Vitre arrière', asset: 'back-cover', name: 'Vitre arrière iPhone 14 Bleu Nuit (grand trou)', price: 2400, baseStock: 11, ageDays: 5, pinnedNew: true, forceAge: 42 },
  { key: 'ip13-port', brand: 'Apple', model: 'iPhone 13', cat: 'Connecteur de charge', asset: 'charging-port', grade: 'qualité OEM', name: 'Nappe connecteur de charge Lightning iPhone 13', price: 1450, baseStock: 14, ageDays: 33 },
  { key: 'ip12-vib', brand: 'Apple', model: 'iPhone 12', cat: 'Vibreur', asset: 'vibrator', grade: 'Taptic Engine OEM', name: 'Vibreur Taptic Engine iPhone 12', price: 1200, baseStock: 8, ageDays: 48 },
  { key: 'ip15-sim', brand: 'Apple', model: 'iPhone 15', cat: 'Tiroir SIM', asset: 'sim-tray', name: 'Tiroir SIM iPhone 15 Noir + éjecteur', price: 650, baseStock: 0, ageDays: 15 },

  // Samsung
  { key: 'a54-oled', brand: 'Samsung', model: 'Galaxy A54', cat: 'Afficheur', asset: 'screen-oled-alt', grade: 'Super AMOLED', name: 'Écran Super AMOLED Samsung Galaxy A54 (avec châssis)', price: 9800, baseStock: 10, ageDays: 1 },
  { key: 'a14-lcd', brand: 'Samsung', model: 'Galaxy A14', cat: 'Afficheur', asset: 'screen-ips-alt', grade: 'Incell avec châssis', name: 'Écran LCD Samsung Galaxy A14 4G / 5G (avec châssis)', price: 2900, baseStock: 25, ageDays: 6 },
  { key: 'a52-oled', brand: 'Samsung', model: 'Galaxy A52', cat: 'Afficheur', asset: 'screen-oled-alt', grade: 'OLED', name: 'Écran OLED Samsung Galaxy A52 / A52s', price: 8400, baseStock: 4, ageDays: 20 },
  { key: 'a12-lcd', brand: 'Samsung', model: 'Galaxy A12', cat: 'Afficheur', asset: 'screen-ips-alt', grade: 'standard', name: 'Écran LCD Samsung Galaxy A12', price: 2200, baseStock: 18, ageDays: 45 },
  { key: 'a54-bat', brand: 'Samsung', model: 'Galaxy A54', cat: 'Batterie', asset: 'battery', grade: 'EB-BA546ABY 5000 mAh', name: 'Batterie Samsung Galaxy A54 5000 mAh', price: 1700, baseStock: 20, ageDays: 3 },
  { key: 's21-cam', brand: 'Samsung', model: 'Galaxy S21', cat: 'Caméra', asset: 'camera-rear', grade: 'original démontage', name: 'Module caméra arrière Samsung Galaxy S21', price: 5400, baseStock: 6, ageDays: 37 },
  { key: 'a14-port', brand: 'Samsung', model: 'Galaxy A14', cat: 'Connecteur de charge', asset: 'charging-port', grade: 'USB-C rev. A145', name: 'Connecteur de charge USB-C Samsung Galaxy A14', price: 550, baseStock: 40, ageDays: 31 },
  { key: 'a32-spk', brand: 'Samsung', model: 'Galaxy A32', cat: 'Haut-parleur', asset: 'speaker', grade: 'OEM', name: 'Haut-parleur sonnerie Samsung Galaxy A32', price: 480, baseStock: 0, ageDays: 38 },

  // Xiaomi / Redmi / Poco
  { key: 'rn11-oled', brand: 'Redmi', model: 'Note 11', cat: 'Afficheur', asset: 'screen-oled', grade: 'AMOLED', name: 'Écran AMOLED Xiaomi Redmi Note 11 / 11S 4G', price: 6200, baseStock: 7, ageDays: 2 },
  { key: 'rn10-lcd', brand: 'Redmi', model: '13C', cat: 'Afficheur', asset: 'screen-ips', grade: 'Incell', name: 'Écran LCD Xiaomi Redmi 13C / Poco C65', price: 2700, baseStock: 15, ageDays: 4 },
  { key: 'rn12-bat', brand: 'Redmi', model: 'Note 12', cat: 'Batterie', asset: 'battery', grade: 'BN5J 5000 mAh', name: 'Batterie BN5J Redmi Note 12 4G 5000 mAh', price: 1350, baseStock: 24, ageDays: 44 },
  { key: 'pocox3-bat', brand: 'Poco', model: 'X3 Pro', cat: 'Batterie', asset: 'battery', grade: 'BN57 5160 mAh', name: 'Batterie BN57 Poco X3 / X3 Pro 5160 mAh', price: 1450, baseStock: 3, ageDays: 39 },
  { key: 'rn11-port', brand: 'Redmi', model: 'Note 11', cat: 'Connecteur de charge', asset: 'charging-port', grade: 'USB-C 33W', name: 'Carte connecteur de charge Redmi Note 11 4G', price: 650, baseStock: 28, ageDays: 52 },
  { key: 'mi11-cam', brand: 'Xiaomi', model: 'Mi 11 Lite', cat: 'Caméra', asset: 'camera-rear', grade: 'original', name: 'Caméra arrière principale Xiaomi Mi 11 Lite 64 MP', price: 3200, baseStock: 5, ageDays: 36 },
  { key: 'rn12-back', brand: 'Redmi', model: 'Note 12', cat: 'Vitre arrière', asset: 'back-cover', name: 'Cache batterie Redmi Note 12 Bleu Glacier', price: 1100, baseStock: 13, ageDays: 5 },
  { key: 'pocof5-flex', brand: 'Poco', model: 'F5', cat: 'Nappe / Flex', asset: 'flex-cable', grade: 'OEM', name: 'Nappe boutons Power / Volume Poco F5', price: 450, baseStock: 17, ageDays: 1 },

  // Oppo / Infinix / Tecno
  { key: 'a78-oled', brand: 'Oppo', model: 'A78', cat: 'Afficheur', asset: 'screen-oled-alt', grade: 'AMOLED', name: 'Écran AMOLED Oppo A78 4G', price: 6900, baseStock: 8, ageDays: 2 },
  { key: 'a54-lcd', brand: 'Oppo', model: 'A54', cat: 'Afficheur', asset: 'screen-ips-alt', grade: 'Incell', name: 'Écran LCD Oppo A54 / A55 / A16', price: 2500, baseStock: 19, ageDays: 33 },
  { key: 'reno8-bat', brand: 'Oppo', model: 'Reno 8', cat: 'Batterie', asset: 'battery', grade: 'BLP929 4500 mAh', name: 'Batterie Oppo Reno 8 BLP929 4500 mAh', price: 1600, baseStock: 10, ageDays: 58 },
  { key: 'hot30-lcd', brand: 'Infinix', model: 'Hot 30', cat: 'Afficheur', asset: 'screen-ips', grade: 'IPS HD+', name: 'Écran LCD Infinix Hot 30 / Hot 30 Play', price: 2300, baseStock: 21, ageDays: 3 },
  { key: 'note30-port', brand: 'Infinix', model: 'Note 30', cat: 'Connecteur de charge', asset: 'charging-port', grade: 'USB-C 45W', name: 'Connecteur de charge Infinix Note 30', price: 500, baseStock: 2, ageDays: 34 },
  { key: 'spark10-lcd', brand: 'Tecno', model: 'Spark 10 Pro', cat: 'Afficheur', asset: 'screen-ips', grade: 'IPS FHD+', name: 'Écran LCD Tecno Spark 10 Pro', price: 2400, baseStock: 14, ageDays: 6 },
  { key: 'camon20-spk', brand: 'Tecno', model: 'Camon 20', cat: 'Haut-parleur', asset: 'speaker', grade: 'OEM', name: 'Haut-parleur sonnerie Tecno Camon 20', price: 420, baseStock: 9, ageDays: 40 },
  { key: 'hot30-sim', brand: 'Infinix', model: 'Hot 30', cat: 'Tiroir SIM', asset: 'sim-tray', name: 'Tiroir SIM Infinix Hot 30 Double SIM + MicroSD', price: 250, baseStock: 25, ageDays: 50 },
  { key: 'a78-flex', brand: 'Oppo', model: 'A78', cat: 'Nappe / Flex', asset: 'flex-cable', grade: 'OEM', name: 'Nappe boutons Power / Volume Oppo A78', price: 380, baseStock: 1, ageDays: 60 },
  { key: 'rn11-vib', brand: 'Redmi', model: 'Note 11', cat: 'Vibreur', asset: 'vibrator', grade: 'OEM', name: 'Moteur vibreur Redmi Note 11', price: 350, baseStock: 15, ageDays: 55 }
];

// 18 commandes réparties sur CURDATE()-6 .. CURDATE() (chaque jour alimente le graphique DZD).
// dayFrac est utilisé uniquement pour daysAgo === 0 afin de rester entre minuit et l'heure courante.
const ORDERS = [
  { code: 'DZDEMO0001', daysAgo: 6, minuteOfDay: 9 * 60 + 25, lastName: 'Benali', firstName: 'Karim', phone: '0550123401', wilaya: '16', delivery: 'domicile', address: 'Cité des 1200 Logements, Bt 14 N°8, Bab Ezzouar, Alger', status: 'livree', items: [['ip11-lcd', 2], ['ip11-bat', 1]] },
  { code: 'DZDEMO0002', daysAgo: 6, minuteOfDay: 16 * 60 + 40, lastName: 'Haddad', firstName: 'Sofiane', phone: '0661234502', wilaya: '31', delivery: 'stopdesk', status: 'livree', items: [['a14-port', 3], ['a12-lcd', 1]] },
  { code: 'DZDEMO0003', daysAgo: 5, minuteOfDay: 10 * 60 + 10, lastName: 'Meziane', firstName: 'Amine', phone: '0770345603', wilaya: '19', delivery: 'domicile', address: 'Rue Didouche Mourad N°22, Sétif Centre', status: 'livree', items: [['rn11-port', 4], ['rn12-bat', 2]] },
  { code: 'DZDEMO0004', daysAgo: 5, minuteOfDay: 18 * 60 + 5, lastName: 'Boudiaf', firstName: 'Walid', phone: '0550456704', wilaya: '25', delivery: 'stopdesk', status: 'annulee', items: [['s21-cam', 1], ['a54-bat', 1]] },
  { code: 'DZDEMO0005', daysAgo: 4, minuteOfDay: 9 * 60 + 50, lastName: 'Cherif', firstName: 'Yacine', phone: '0661567805', wilaya: '09', delivery: 'domicile', address: 'Cité 5 Juillet, Villa 42, Boufarik, Blida', status: 'livree', items: [['ip13pro-oled', 2]] },
  { code: 'DZDEMO0006', daysAgo: 4, minuteOfDay: 14 * 60 + 15, lastName: 'Khelifi', firstName: 'Nassim', phone: '0770678906', wilaya: '23', delivery: 'stopdesk', status: 'livree', items: [['hot30-lcd', 2], ['hot30-sim', 2]] },
  { code: 'DZDEMO0007', daysAgo: 4, minuteOfDay: 17 * 60 + 30, lastName: 'Saidi', firstName: 'Bilal', phone: '0550789007', wilaya: '06', delivery: 'domicile', address: 'Rue de la Liberté, Ihaddaden, Béjaïa', status: 'expediee', items: [['a54-oled', 1], ['a54-bat', 2]] },
  { code: 'DZDEMO0008', daysAgo: 3, minuteOfDay: 11 * 60 + 20, lastName: 'Belkacem', firstName: 'Riad', phone: '0661890108', wilaya: '15', delivery: 'stopdesk', status: 'expediee', items: [['ip12-bat', 2], ['ip13-port', 1]] },
  { code: 'DZDEMO0009', daysAgo: 3, minuteOfDay: 15 * 60 + 45, lastName: 'Mansouri', firstName: 'Islam', phone: '0770901209', wilaya: '13', delivery: 'domicile', address: 'Bd Imama N°15, Mansourah, Tlemcen', status: 'livree', items: [['a78-oled', 1], ['a78-flex', 1]] },
  { code: 'DZDEMO0010', daysAgo: 2, minuteOfDay: 10 * 60 + 5, lastName: 'Zerrouki', firstName: 'Mehdi', phone: '0550012310', wilaya: '16', delivery: 'stopdesk', status: 'confirmee', items: [['ip13pro-oled', 2], ['ip13pro-cam', 1]] },
  { code: 'DZDEMO0011', daysAgo: 2, minuteOfDay: 13 * 60 + 35, lastName: 'Brahimi', firstName: 'Adel', phone: '0661123411', wilaya: '19', delivery: 'domicile', address: 'Cité El Hidhab, Bt C N°4, Sétif', status: 'expediee', items: [['a52-oled', 2], ['pocox3-bat', 2]] },
  { code: 'DZDEMO0012', daysAgo: 2, minuteOfDay: 18 * 60 + 10, lastName: 'Djellal', firstName: 'Oussama', phone: '0770234512', wilaya: '35', delivery: 'stopdesk', status: 'livree', items: [['rn11-oled', 3], ['mi11-cam', 1]] },
  { code: 'DZDEMO0013', daysAgo: 1, minuteOfDay: 9 * 60 + 40, lastName: 'Amrani', firstName: 'Fares', phone: '0550345613', wilaya: '25', delivery: 'domicile', address: 'Cité Boussouf, Rue 12 N°3, Constantine', status: 'expediee', items: [['ip13pro-cam', 1], ['ip14-back', 1]] },
  { code: 'DZDEMO0014', daysAgo: 1, minuteOfDay: 14 * 60 + 50, lastName: 'Guettaf', firstName: 'Sami', phone: '0661456714', wilaya: '31', delivery: 'stopdesk', status: 'confirmee', items: [['spark10-lcd', 2], ['note30-port', 2]] },
  { code: 'DZDEMO0015', daysAgo: 1, minuteOfDay: 19 * 60 + 15, lastName: 'Larbi', firstName: 'Anis', phone: '0770567815', wilaya: '42', delivery: 'domicile', address: 'Coopérative El Feth, Kolea, Tipaza', status: 'nouvelle', items: [['a14-lcd', 2], ['ip11-bat', 2]] },
  { code: 'DZDEMO0016', daysAgo: 0, dayFrac: 0.2, lastName: 'Bouzid', firstName: 'Lyes', phone: '0550678916', wilaya: '16', delivery: 'stopdesk', status: 'confirmee', items: [['ip13pro-oled', 1], ['a54-oled', 1]] },
  { code: 'DZDEMO0017', daysAgo: 0, dayFrac: 0.55, lastName: 'Toumi', firstName: 'Ayoub', phone: '0661789017', wilaya: '19', delivery: 'domicile', address: 'Ain Arnat, Route de Béjaïa, Sétif', status: 'nouvelle', items: [['rn11-oled', 2], ['rn12-back', 1]] },
  { code: 'DZDEMO0018', daysAgo: 0, dayFrac: 0.85, lastName: 'Mokrani', firstName: 'Ilyes', phone: '0770890118', wilaya: '23', delivery: 'stopdesk', status: 'nouvelle', items: [['ip12-bat', 1], ['hot30-lcd', 1], ['camon20-spk', 1]] }
];

const REQUESTS = [
  { fullName: 'Atelier PhoneFix Oran', partName: 'Carte mère Samsung Galaxy S22 Ultra 256 Go débloquée', phone: '0551112233', status: 'nouvelle', daysAgo: 0, minuteOfDay: 10 * 60 + 15 },
  { fullName: 'Mohamed B.', partName: 'Écran OLED iPhone 14 Pro Max avec châssis', phone: '0662223344', status: 'nouvelle', daysAgo: 1, minuteOfDay: 16 * 60 + 20 },
  { fullName: 'Réparation Express Sétif', partName: 'Nappe bouton Power Xiaomi Redmi Note 13 Pro 5G', phone: '0773334455', status: 'nouvelle', daysAgo: 2, minuteOfDay: 11 * 60 + 5 },
  { fullName: 'Salim K.', partName: 'Vitre caméra arrière iPhone 13 (lot de 10)', phone: '0554445566', status: 'traitee', daysAgo: 3, minuteOfDay: 14 * 60 },
  { fullName: 'GSM Service Constantine', partName: 'Batterie originale Samsung Galaxy A34 EB-BA346ABY', phone: '0665556677', status: 'traitee', daysAgo: 4, minuteOfDay: 9 * 60 + 30 }
];

const BANNER = {
  title: 'Écrans & batteries testés',
  imageUrl: '/uploads/demo-banner-atelier.webp',
  linkUrl: '/catalog?new=1'
};

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getDemoCatalogPlan() {
  return PARTS.map(part => ({
    key: part.key,
    slug: `dz-${part.key}`,
    baseStock: part.baseStock,
    ageDays: part.forceAge ?? part.ageDays,
    isNew: part.pinnedNew ? 1 : 0,
    images: [getDemoPartImage(part)]
  }));
}

export function getDemoPartImage(part) {
  // Une seule photo principale par pièce, exactement comme dans l'admin (upload maxCount: 1).
  return `/uploads/demo-${part.asset}.webp`;
}

function getDemoPartSeedImages(part) {
  // Tous les visuels que le seed a pu générer pour cette pièce (seuls ceux-ci peuvent être nettoyés).
  const base = `/uploads/demo-${part.asset}`;
  return new Set([`${base}.webp`, `${base}-detail.webp`, `${base}-verso.webp`]);
}

async function copyDemoAssets(targetDir) {
  const requiredFiles = new Set([
    path.basename(BANNER.imageUrl),
    ...PARTS.map(part => path.basename(getDemoPartImage(part)))
  ]);
  const missing = [];
  for (const file of requiredFiles) {
    try {
      await fs.access(path.join(DEMO_ASSETS_DIR, file));
    } catch {
      missing.push(file);
    }
  }
  if (missing.length) {
    throw new Error(`Assets de démonstration manquants dans ${DEMO_ASSETS_DIR} : ${missing.join(', ')}`);
  }
  const entries = await fs.readdir(DEMO_ASSETS_DIR);
  const webpFiles = entries.filter(name => name.endsWith('.webp')).sort();
  await fs.mkdir(targetDir, { recursive: true });
  for (const file of webpFiles) {
    await fs.copyFile(path.join(DEMO_ASSETS_DIR, file), path.join(targetDir, path.basename(file)));
  }
  return webpFiles.length;
}

function orderCreatedAtSql(order) {
  if (order.daysAgo > 0) {
    return { sql: 'DATE_SUB(CURDATE(), INTERVAL ? DAY) + INTERVAL ? MINUTE', params: [order.daysAgo, order.minuteOfDay] };
  }
  return {
    sql: 'TIMESTAMP(CURDATE()) + INTERVAL FLOOR(TIMESTAMPDIFF(SECOND, CURDATE(), NOW()) * ?) SECOND',
    params: [Math.min(0.99, Math.max(0, Number(order.dayFrac) || 0.5))]
  };
}

export async function seedDemo({ db = pool, targetUploadDir = uploadDir, log = console.log } = {}) {
  const copiedAssets = await copyDemoAssets(targetUploadDir);
  const connection = await db.getConnection();
  const stats = {
    copiedAssets,
    ratesConfigured: 0,
    partsCreated: 0,
    galleriesFilled: 0,
    galleriesUpgraded: 0,
    ordersCreated: 0,
    requestsCreated: 0,
    bannerCreated: false,
    lowStockCount: 0,
    outOfStockCount: 0,
    trackSamples: []
  };

  try {
    await connection.beginTransaction();

    // 1. Tarifs de livraison : uniquement les wilayas manquantes ou encore à 0 / 0.
    let [wilayaRows] = await connection.execute('SELECT id, code, wilaya_name, home_fee, stopdesk_fee FROM delivery_rates');
    const wilayaByCode = new Map(wilayaRows.map(row => [String(row.code).padStart(2, '0'), row]));
    for (const [code, wilayaName, homeFee, stopdeskFee] of WILAYA_RATES) {
      const existing = wilayaByCode.get(code);
      if (!existing) {
        const [inserted] = await connection.execute(
          'INSERT INTO delivery_rates (code, wilaya_name, home_fee, stopdesk_fee) VALUES (?, ?, ?, ?)',
          [code, wilayaName, homeFee, stopdeskFee]
        );
        const row = { id: Number(inserted.insertId), code, wilaya_name: wilayaName, home_fee: homeFee, stopdesk_fee: stopdeskFee };
        wilayaByCode.set(code, row);
        stats.ratesConfigured += 1;
      } else if (Number(existing.home_fee) === 0 && Number(existing.stopdesk_fee) === 0) {
        const [updated] = await connection.execute(
          'UPDATE delivery_rates SET home_fee = ?, stopdesk_fee = ? WHERE id = ? AND home_fee = 0 AND stopdesk_fee = 0',
          [homeFee, stopdeskFee, existing.id]
        );
        if (updated.affectedRows > 0) {
          existing.home_fee = homeFee;
          existing.stopdesk_fee = stopdeskFee;
          stats.ratesConfigured += 1;
        }
      }
    }

    // 2. Marques : recherche par slug OU nom (les 2 colonnes sont UNIQUE) ; logo et éventuel renommage préservés.
    const brandIds = new Map();
    for (const name of BRANDS) {
      const slug = slugify(name);
      const [rows] = await connection.execute('SELECT id FROM brands WHERE slug = ? OR name = ? LIMIT 1', [slug, name]);
      if (rows.length) {
        brandIds.set(name, Number(rows[0].id));
      } else {
        const [inserted] = await connection.execute('INSERT INTO brands (name, slug) VALUES (?, ?)', [name, slug]);
        brandIds.set(name, Number(inserted.insertId));
      }
    }

    // 3. Modèles de téléphones (images personnalisées préservées).
    const modelIds = new Map();
    for (const [brandName, modelNames] of Object.entries(MODELS)) {
      const brandId = brandIds.get(brandName);
      for (const modelName of modelNames) {
        const [rows] = await connection.execute('SELECT id FROM phone_models WHERE brand_id = ? AND name = ? LIMIT 1', [brandId, modelName]);
        if (rows.length) {
          modelIds.set(`${brandName}::${modelName}`, Number(rows[0].id));
        } else {
          const [inserted] = await connection.execute('INSERT INTO phone_models (brand_id, name) VALUES (?, ?)', [brandId, modelName]);
          modelIds.set(`${brandName}::${modelName}`, Number(inserted.insertId));
        }
      }
    }

    // 4. Catégories + icônes SVG natives (une icône personnalisée existante n'est jamais remplacée).
    const categoryIds = new Map();
    for (const { name, preset } of CATEGORIES) {
      const slug = slugify(name);
      const iconUrl = `preset:${preset}`;
      const [rows] = await connection.execute('SELECT id, icon_url FROM categories WHERE slug = ? OR name = ? LIMIT 1', [slug, name]);
      if (rows.length) {
        categoryIds.set(name, Number(rows[0].id));
        if (!String(rows[0].icon_url || '').trim()) {
          await connection.execute('UPDATE categories SET icon_url = ? WHERE id = ?', [iconUrl, rows[0].id]);
        }
      } else {
        const [inserted] = await connection.execute('INSERT INTO categories (name, slug, icon_url) VALUES (?, ?, ?)', [name, slug, iconUrl]);
        categoryIds.set(name, Number(inserted.insertId));
      }
    }

    // 5. Pièces détachées + photo principale unique (cohérent avec l'admin : 1 photo par produit).
    const partByKey = new Map();
    for (const part of PARTS) {
      const slug = `dz-${part.key}`;
      const brandId = brandIds.get(part.brand);
      const modelId = modelIds.get(`${part.brand}::${part.model}`);
      const categoryId = categoryIds.get(part.cat);
      const description = DESCRIPTIONS[part.asset.replace(/-alt$/, '')](part.grade || 'OEM');
      const ageDays = part.forceAge ?? part.ageDays;
      const isNew = part.pinnedNew ? 1 : 0;

      const [existing] = await connection.execute('SELECT id FROM parts WHERE slug = ? LIMIT 1', [slug]);
      let partId;
      if (existing.length) {
        partId = Number(existing[0].id);
      } else {
        const [inserted] = await connection.execute(
          `INSERT INTO parts (brand_id, model_id, category_id, name, slug, description, price, stock, is_new, is_best_seller, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, DATE_SUB(NOW(), INTERVAL ? DAY) + INTERVAL ? MINUTE)`,
          [brandId, modelId, categoryId, part.name, slug, description, part.price, part.baseStock, isNew, ageDays, (part.key.length * 37) % 480]
        );
        partId = Number(inserted.insertId);
        stats.partsCreated += 1;
      }

      const [imageRows] = await connection.execute('SELECT id, image_url FROM part_images WHERE part_id = ? ORDER BY id', [partId]);
      const mainImageUrl = getDemoPartImage(part);
      if (imageRows.length === 0) {
        await connection.execute('INSERT INTO part_images (part_id, image_url) VALUES (?, ?)', [partId, mainImageUrl]);
        stats.galleriesFilled += 1;
      } else {
        // Ramène la pièce à 1 seule photo principale. Ne supprime ou ne réécrit JAMAIS une photo
        // personnalisée ajoutée dans l'admin : seuls les visuels seed de cette pièce sont nettoyés.
        const seedUrls = getDemoPartSeedImages(part);
        const hasCustomImage = imageRows.some(row => !seedUrls.has(row.image_url));
        let upgraded = false;
        if (hasCustomImage) {
          for (const row of imageRows) {
            if (!seedUrls.has(row.image_url)) continue;
            await connection.execute('DELETE FROM part_images WHERE id = ?', [row.id]);
            upgraded = true;
          }
        } else {
          const [first, ...extraSeedRows] = imageRows;
          if (first.image_url !== mainImageUrl) {
            await connection.execute('UPDATE part_images SET image_url = ? WHERE id = ?', [mainImageUrl, first.id]);
            upgraded = true;
          }
          for (const row of extraSeedRows) {
            await connection.execute('DELETE FROM part_images WHERE id = ?', [row.id]);
            upgraded = true;
          }
        }
        if (upgraded) stats.galleriesUpgraded += 1;
      }
      partByKey.set(part.key, { id: partId, name: part.name, price: part.price, baseStock: part.baseStock });
    }

    // 6. Commandes de démonstration (code_suivi déterministe : aucune duplication au relancement).
    for (const order of ORDERS) {
      const [existing] = await connection.execute('SELECT id, status FROM orders WHERE code_suivi = ? LIMIT 1', [order.code]);
      if (existing.length) {
        if (['DZDEMO0007', 'DZDEMO0012', 'DZDEMO0017'].includes(order.code)) {
          stats.trackSamples.push({ code: order.code, phone: order.phone, status: existing[0].status });
        }
        continue;
      }
      const wilaya = wilayaByCode.get(order.wilaya);
      if (!wilaya) throw new Error(`Wilaya ${order.wilaya} absente de delivery_rates.`);
      const deliveryFee = Number(order.delivery === 'domicile' ? wilaya.home_fee : wilaya.stopdesk_fee);
      let itemsTotal = 0;
      const resolvedItems = order.items.map(([key, quantity]) => {
        const part = partByKey.get(key);
        if (!part) throw new Error(`Pièce de démo inconnue dans ${order.code} : ${key}`);
        const lineTotal = Number((part.price * quantity).toFixed(2));
        itemsTotal = Number((itemsTotal + lineTotal).toFixed(2));
        return { partId: part.id, partName: part.name, quantity, unitPrice: part.price, lineTotal };
      });
      const total = Number((itemsTotal + deliveryFee).toFixed(2));
      const stockRestored = order.status === 'annulee' ? 1 : 0;
      const createdAt = orderCreatedAtSql(order);
      const [orderResult] = await connection.execute(
        `INSERT INTO orders
           (code_suivi, last_name, first_name, phone, delivery_type, wilaya_id, wilaya_name, address,
            items_total, delivery_fee, total, status, stock_restored, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${createdAt.sql})`,
        [
          order.code, order.lastName, order.firstName, order.phone, order.delivery,
          wilaya.id, wilaya.wilaya_name, order.delivery === 'domicile' ? order.address : null,
          itemsTotal, deliveryFee, total, order.status, stockRestored, ...createdAt.params
        ]
      );
      const orderId = Number(orderResult.insertId);
      for (const item of resolvedItems) {
        await connection.execute(
          'INSERT INTO order_items (order_id, part_id, part_name, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?)',
          [orderId, item.partId, item.partName, item.quantity, item.unitPrice, item.lineTotal]
        );
      }
      stats.ordersCreated += 1;
      if (['DZDEMO0007', 'DZDEMO0012', 'DZDEMO0017'].includes(order.code)) {
        stats.trackSamples.push({ code: order.code, phone: order.phone, status: order.status });
      }
    }

    // 7. Vérité du stock : stock initial − toutes les commandes NON annulées (démo + vraies commandes boutique).
    const demoPartIds = [...partByKey.values()].map(part => part.id);
    const placeholders = demoPartIds.map(() => '?').join(',');
    const [soldRows] = await connection.query(
      `SELECT oi.part_id AS part_id, COALESCE(SUM(oi.quantity), 0) AS sold
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.status <> 'annulee' AND oi.part_id IN (${placeholders})
       GROUP BY oi.part_id`,
      demoPartIds
    );
    const soldByPart = new Map(soldRows.map(row => [Number(row.part_id), Number(row.sold)]));
    for (const part of partByKey.values()) {
      const sold = soldByPart.get(part.id) || 0;
      const finalStock = Math.max(0, part.baseStock - sold);
      await connection.execute('UPDATE parts SET stock = ? WHERE id = ?', [finalStock, part.id]);
      if (finalStock === 0) stats.outOfStockCount += 1;
      else if (finalStock <= LOW_STOCK_THRESHOLD) stats.lowStockCount += 1;
    }

    // 8. Bannière d'accueil active (ajoutée une seule fois, les autres bannières sont conservées).
    const [bannerRows] = await connection.execute('SELECT id FROM banners WHERE image_url = ? LIMIT 1', [BANNER.imageUrl]);
    if (!bannerRows.length) {
      await connection.execute(
        'INSERT INTO banners (title, image_url, link_url, is_active, sort_order) VALUES (?, ?, ?, 1, 0)',
        [BANNER.title, BANNER.imageUrl, BANNER.linkUrl]
      );
      stats.bannerCreated = true;
    }

    // 9. Demandes de pièces introuvables (dédupliquées par téléphone + intitulé).
    for (const request of REQUESTS) {
      const [existing] = await connection.execute(
        'SELECT id FROM product_requests WHERE phone = ? AND part_name = ? LIMIT 1',
        [request.phone, request.partName]
      );
      if (existing.length) continue;
      await connection.execute(
        `INSERT INTO product_requests (full_name, part_name, phone, status, created_at)
         VALUES (?, ?, ?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY) + INTERVAL ? MINUTE)`,
        [request.fullName, request.partName, request.phone, request.status, request.daysAgo, request.minuteOfDay]
      );
      stats.requestsCreated += 1;
    }

    const [sales7dRows] = await connection.execute(
      `SELECT COALESCE(SUM(total), 0) AS revenue, COUNT(*) AS orders_count
       FROM orders
       WHERE created_at >= CURDATE() - INTERVAL 6 DAY AND created_at < CURDATE() + INTERVAL 1 DAY AND status <> 'annulee'`
    );
    stats.revenue7d = Number(sales7dRows[0].revenue);
    stats.activeOrders7d = Number(sales7dRows[0].orders_count);
    stats.trackSamples.sort((a, b) => a.code.localeCompare(b.code));

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  if (log) {
    log('\n✅ Données de démonstration DZFAST prêtes (vos données et photos personnalisées sont préservées).');
    log(`   • Images WebP copiées dans uploads/ : ${stats.copiedAssets}`);
    log(`   • Tarifs wilayas renseignés (uniquement ceux à 0/0) : ${stats.ratesConfigured}`);
    log(`   • Catalogue : ${BRANDS.length} marques, ${Object.values(MODELS).flat().length} modèles, ${CATEGORIES.length} catégories, ${PARTS.length} pièces (nouvelles : ${stats.partsCreated}, galeries complétées : ${stats.galleriesFilled}, galeries ramenées à 1 photo principale : ${stats.galleriesUpgraded})`);
    log(`   • Stocks démo : ${stats.outOfStockCount} en rupture, ${stats.lowStockCount} en stock faible (≤ ${LOW_STOCK_THRESHOLD}), ${PARTS.length - stats.outOfStockCount - stats.lowStockCount} en stock`);
    log(`   • Commandes démo créées : ${stats.ordersCreated} / ${ORDERS.length} · Demandes de pièces créées : ${stats.requestsCreated} / ${REQUESTS.length}`);
    log(`   • Bannière d'accueil : ${stats.bannerCreated ? 'ajoutée et active' : 'déjà présente'}`);
    log(`   • CA affiché sur 7 jours (toutes commandes non annulées) : ${stats.revenue7d.toLocaleString('fr-DZ')} DZD sur ${stats.activeOrders7d} commande(s)`);
    log('\n📦 Tester le suivi client sur /suivi :');
    for (const sample of stats.trackSamples) {
      log(`   - Code : ${sample.code}  |  Téléphone : ${sample.phone}  (${sample.status})`);
    }
    log('');
  }
  return stats;
}

const isDirectRun = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectRun) {
  seedDemo()
    .then(async () => { await pool.end(); })
    .catch(async error => {
      if (error?.code === 'ER_NO_SUCH_TABLE' || error?.code === 'ER_BAD_DB_ERROR') {
        console.error("❌ Base non initialisée : lancez d'abord `npm run init-db` dans backend/ avant `npm run seed:demo`.");
      } else if (error?.code === 'ECONNREFUSED') {
        console.error('❌ Impossible de joindre MySQL : vérifiez que le serveur MySQL est démarré et que backend/.env est correct.');
      } else {
        console.error('❌ Échec du peuplement de démonstration :', error);
      }
      await pool.end();
      process.exitCode = 1;
    });
}
