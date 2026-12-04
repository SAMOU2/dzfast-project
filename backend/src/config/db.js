import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const connectionLimit = Math.min(10, Math.max(1, Number(process.env.DB_CONNECTION_LIMIT || 5)));

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'dzfast',
  waitForConnections: true,
  connectionLimit,
  queueLimit: 25,
  charset: 'utf8mb4',
  decimalNumbers: true,
  namedPlaceholders: true
});

export default pool;
