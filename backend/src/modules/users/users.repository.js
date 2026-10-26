import { pool } from '../../infra/postgres.js';

export const findByUsername = async (username) =>
  (await pool.query('SELECT * FROM users WHERE username = $1', [username])).rows[0];

export const create = async ({ username, passwordHash }) =>
  (await pool.query(
    'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
    [username, passwordHash],
  )).rows[0];
