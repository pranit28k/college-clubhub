import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(rootDir, '.env') });

const nodeEnv = process.env.NODE_ENV ?? 'development';
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error('JWT_SECRET environment variable is required.');
}

if (nodeEnv === 'production' && jwtSecret.includes('change-in-production')) {
  throw new Error('Production deployment requires a strong non-default JWT_SECRET.');
}

export const env = {
  NODE_ENV: nodeEnv,
  PORT: Number(process.env.PORT ?? 4000),
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '8h',
  DB_PATH: path.resolve(rootDir, process.env.DB_PATH ?? './database/clgclub.db'),
  SCHEMA_PATH: path.join(rootDir, 'database', 'schema.sql'),
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL ?? 'admin@college.edu',
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345',
  SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME ?? 'Dr. Rajesh Verma',
  SEED_ADMIN_ID: process.env.SEED_ADMIN_ID ?? 'ADM-001',
  SEED_ADMIN_DEPT: process.env.SEED_ADMIN_DEPT ?? 'Administration',
};
