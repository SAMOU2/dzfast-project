import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbName = process.env.DB_NAME || 'dzfast';
const safeDbName = dbName.replace(/[^a-zA-Z0-9_]/g, '');
if (!safeDbName || safeDbName !== dbName) {
  throw new Error('DB_NAME contient des caractères non autorisés. Utilisez uniquement lettres, chiffres et underscore.');
}
const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true
};

let connection;
if (process.env.DB_CREATE_IF_MISSING === 'true') {
  // Pour un serveur local/VPS où cet utilisateur MySQL a le droit CREATE DATABASE.
  connection = await mysql.createConnection(dbConfig);
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.changeUser({ database: safeDbName });
} else {
  // Sur cPanel, créez d'abord la base et attribuez les privilèges dans MySQL Databases.
  connection = await mysql.createConnection({ ...dbConfig, database: safeDbName });
}
const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
await connection.query(schema);

// Migration idempotente pour les bases DZFAST déjà initialisées avant l'ajout des médias 3D.
const [model3dColumns] = await connection.execute(
  `SELECT COLUMN_NAME FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'parts' AND COLUMN_NAME = 'model_3d_url'`,
  [safeDbName]
);
if (!model3dColumns.length) {
  await connection.query('ALTER TABLE parts ADD COLUMN model_3d_url VARCHAR(500) NULL AFTER description');
}
await connection.query(`
  CREATE TABLE IF NOT EXISTS part_360_images (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    part_id BIGINT UNSIGNED NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    frame_order INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_part_360_order (part_id, frame_order, id),
    CONSTRAINT fk_part_360_images_part FOREIGN KEY (part_id) REFERENCES parts(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`);

const wilayas = [
  ['01','Adrar'],['02','Chlef'],['03','Laghouat'],['04','Oum El Bouaghi'],['05','Batna'],['06','Béjaïa'],['07','Biskra'],['08','Béchar'],['09','Blida'],['10','Bouira'],
  ['11','Tamanrasset'],['12','Tébessa'],['13','Tlemcen'],['14','Tiaret'],['15','Tizi Ouzou'],['16','Alger'],['17','Djelfa'],['18','Jijel'],['19','Sétif'],['20','Saïda'],
  ['21','Skikda'],['22','Sidi Bel Abbès'],['23','Annaba'],['24','Guelma'],['25','Constantine'],['26','Médéa'],['27','Mostaganem'],['28',"M'Sila"],['29','Mascara'],['30','Ouargla'],
  ['31','Oran'],['32','El Bayadh'],['33','Illizi'],['34','Bordj Bou Arréridj'],['35','Boumerdès'],['36','El Tarf'],['37','Tindouf'],['38','Tissemsilt'],['39','El Oued'],['40','Khenchela'],
  ['41','Souk Ahras'],['42','Tipaza'],['43','Mila'],['44','Aïn Defla'],['45','Naâma'],['46','Aïn Témouchent'],['47','Ghardaïa'],['48','Relizane'],['49','Timimoun'],['50','Bordj Badji Mokhtar'],
  ['51','Ouled Djellal'],['52','Béni Abbès'],['53','In Salah'],['54','In Guezzam'],['55','Touggourt'],['56','Djanet'],['57',"El M'Ghair"],['58','El Meniaa']
];
for (const [code, name] of wilayas) {
  await connection.execute(
    'INSERT INTO delivery_rates (code, wilaya_name, home_fee, stopdesk_fee) VALUES (?, ?, 0, 0) ON DUPLICATE KEY UPDATE wilaya_name = VALUES(wilaya_name)',
    [code, name]
  );
}

const brands = ['Apple','Samsung','Oppo','Xiaomi'];
for (const name of brands) {
  const slug = name.toLowerCase();
  await connection.execute('INSERT IGNORE INTO brands (name, slug) VALUES (?, ?)', [name, slug]);
}
const categories = ['Afficheur','Batterie','Caméra','Tiroir SIM'];
for (const name of categories) {
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  await connection.execute('INSERT IGNORE INTO categories (name, slug) VALUES (?, ?)', [name, slug]);
}

const email = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.SUPERADMIN_PASSWORD || '';
if (email && password) {
  if (password.length < 10) throw new Error('SUPERADMIN_PASSWORD doit contenir au moins 10 caractères.');
  const [existing] = await connection.execute('SELECT id FROM admins WHERE email = ?', [email]);
  if (!existing.length) {
    const hash = await bcrypt.hash(password, 12);
    await connection.execute(
      'INSERT INTO admins (name, email, password_hash, role) VALUES (?, ?, ?, \'superadmin\')',
      [process.env.SUPERADMIN_NAME || 'Super Admin', email, hash]
    );
    console.log(`Compte superadmin créé : ${email}`);
  } else {
    console.log(`Le compte ${email} existe déjà ; aucun mot de passe n'a été modifié.`);
  }
} else {
  console.log('Compte superadmin non créé : renseignez SUPERADMIN_EMAIL et SUPERADMIN_PASSWORD dans .env.');
}

await connection.end();
console.log(`Base ${safeDbName} initialisée : ${wilayas.length} wilayas, marques et catégories de départ.`);
