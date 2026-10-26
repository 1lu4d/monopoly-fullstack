// Minimal runner. Swap for node-pg-migrate / drizzle when schema grows.
import { readdirSync, readFileSync } from 'node:fs';
import { pool } from '../src/infra/postgres.js';

const dir = new URL('../src/db/migrations/', import.meta.url);
for (const f of readdirSync(dir).sort()) {
  await pool.query(readFileSync(new URL(f, dir), 'utf8'));
  console.log('applied', f);
}
await pool.end();
