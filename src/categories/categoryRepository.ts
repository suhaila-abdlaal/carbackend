import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export interface Category {
  category_id: number;
  name: string;
  daily_rate: string;
  deposit_amount: string;
  created_at: Date;
}

export interface CreateCategoryInput {
  name: string;
  daily_rate: number;
  deposit_amount: number;
}

export interface UpdateCategoryInput {
  name?: string | undefined;
  daily_rate?: number | undefined;
  deposit_amount?: number | undefined;
}

export async function findAllCategories(
  pagination: PaginationParams,
): Promise<{ rows: Category[]; total: number }> {
  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM categories`,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const result = await pool.query<Category>(
    `SELECT category_id, name, daily_rate, deposit_amount, created_at
     FROM categories
     ORDER BY category_id ASC
     LIMIT $1 OFFSET $2`,
    [pagination.limit, pagination.offset],
  );

  return { rows: result.rows, total };
}

export async function findCategoryById(categoryId: number): Promise<Category | null> {
  const result = await pool.query<Category>(
    `SELECT category_id, name, daily_rate, deposit_amount, created_at
     FROM categories
     WHERE category_id = $1`,
    [categoryId],
  );
  return result.rows[0] ?? null;
}

export async function findCategoryByName(name: string): Promise<Category | null> {
  const result = await pool.query<Category>(
    `SELECT category_id, name, daily_rate, deposit_amount, created_at
     FROM categories
     WHERE LOWER(name) = LOWER($1)`,
    [name.trim()],
  );
  return result.rows[0] ?? null;
}

export async function createCategory(data: CreateCategoryInput): Promise<Category> {
  const result = await pool.query<Category>(
    `INSERT INTO categories (name, daily_rate, deposit_amount)
     VALUES ($1, $2, $3)
     RETURNING category_id, name, daily_rate, deposit_amount, created_at`,
    [data.name.trim(), data.daily_rate, data.deposit_amount],
  );
  const created = result.rows[0];
  if (!created) {
    throw new Error('Failed to insert category.');
  }
  return created;
}

export async function updateCategory(
  categoryId: number,
  data: UpdateCategoryInput,
): Promise<Category | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (data.name !== undefined) {
    fields.push(`name = $${idx++}`);
    values.push(data.name.trim());
  }
  if (data.daily_rate !== undefined) {
    fields.push(`daily_rate = $${idx++}`);
    values.push(data.daily_rate);
  }
  if (data.deposit_amount !== undefined) {
    fields.push(`deposit_amount = $${idx++}`);
    values.push(data.deposit_amount);
  }

  if (fields.length === 0) {
    return findCategoryById(categoryId);
  }

  values.push(categoryId);

  const result = await pool.query<Category>(
    `UPDATE categories
     SET ${fields.join(', ')}
     WHERE category_id = $${idx}
     RETURNING category_id, name, daily_rate, deposit_amount, created_at`,
    values,
  );
  return result.rows[0] ?? null;
}

export async function deleteCategory(categoryId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM categories WHERE category_id = $1`,
    [categoryId],
  );
  return (result.rowCount ?? 0) > 0;
}