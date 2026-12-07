import { pool } from '../db/database.js';

export interface UserRecord {
  user_id: number;
  full_name: string;
  email: string;
  password_hash: string;
  created_at: Date;   
}

export interface PublicUser {
  user_id: number;
  full_name: string;
  email: string;
  created_at: Date;
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const result = await pool.query<UserRecord>(
    `SELECT user_id, full_name, email, password_hash, created_at
     FROM users
     WHERE email = $1`,
    [email.toLowerCase().trim()],
  );
  return result.rows[0] ?? null;
}

export async function findUserById(userId: number): Promise<PublicUser | null> {
  const result = await pool.query<PublicUser>(
    `SELECT user_id, full_name, email, created_at
     FROM users
     WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

export async function createUser(
  fullName: string,
  email: string,
  passwordHash: string,
): Promise<PublicUser> {
  const result = await pool.query<PublicUser>(
    `INSERT INTO users (full_name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING user_id, full_name, email, created_at`,
    [fullName.trim(), email.toLowerCase().trim(), passwordHash],
  );
  const created = result.rows[0];
  if (!created) {
    throw new Error('Failed to insert user.');
  }
  return created;
}