import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();
import { fileURLToPath } from 'node:url';

const configDir = path.dirname(fileURLToPath(import.meta.url));
export const backendRoot = path.resolve(configDir, '../..');
export const uploadDir = path.resolve(backendRoot, process.env.UPLOAD_DIR || 'uploads');
