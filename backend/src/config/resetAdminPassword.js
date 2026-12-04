import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';

dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url))
});

const email = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SUPERADMIN_PASSWORD || '';

if (!email || password.length < 10) {
  throw new Error('Vérifiez les paramètres admin dans backend/.env');
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

try {
  const [admins] = await db.execute(
    'SELECT id, email FROM admins WHERE email = ? LIMIT 1',
    [email]
  );

  if (!admins.length) {
    throw new Error('Compte administrateur introuvable.');
  }

  const hash = await bcrypt.hash(password, 12);

  await db.execute(
    'UPDATE admins SET password_hash = ? WHERE id = ?',
    [hash, admins[0].id]
  );

  console.log('Mot de passe administrateur réinitialisé.');
  console.log('Compte : ' + email);
} finally {
  await db.end();
}