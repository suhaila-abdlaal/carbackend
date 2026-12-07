import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export type PaymentMethod = 'cash' | 'card' | 'transfer';
export type PaymentStatus = 'pending' | 'completed' | 'refunded';

export interface Payment {
  payment_id: number;
  rental_id: number;
  amount: string;
  payment_date: Date;
  method: PaymentMethod;
  status: PaymentStatus;
  created_at: Date;
}

export interface PaymentFilters {
  rental_id?: number | undefined;
  method?: PaymentMethod | undefined;
  status?: PaymentStatus | undefined;
}

export interface CreatePaymentInput {
  rental_id: number;
  amount: number;
  payment_date?: string | undefined;
  method: PaymentMethod;
  status?: PaymentStatus | undefined;
}

export interface UpdatePaymentInput {
  amount?: number | undefined;
  payment_date?: string | undefined;
  method?: PaymentMethod | undefined;
  status?: PaymentStatus | undefined;
}

function buildWhereClause(filters: PaymentFilters): {
  clause: string;
  values: unknown[];
} {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (filters.rental_id !== undefined) {
    conditions.push(`rental_id = $${idx++}`);
    values.push(filters.rental_id);
  }
  if (filters.method !== undefined) {
    conditions.push(`method = $${idx++}`);
    values.push(filters.method);
  }
  if (filters.status !== undefined) {
    conditions.push(`status = $${idx++}`);
    values.push(filters.status);
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
  };
}

export async function findAllPayments(
  pagination: PaginationParams,
  filters: PaymentFilters,
): Promise<{ rows: Payment[]; total: number }> {
  const { clause, values } = buildWhereClause(filters);

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM payments ${clause}`,
    values,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const dataValues = [...values, pagination.limit, pagination.offset];
  const limitParam = `$${values.length + 1}`;
  const offsetParam = `$${values.length + 2}`;

  const result = await pool.query<Payment>(
    `SELECT payment_id, rental_id, amount, payment_date, method, status, created_at
     FROM payments
     ${clause}
     ORDER BY payment_id DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataValues,
  );

  return { rows: result.rows, total };
}

export async function findPaymentById(paymentId: number): Promise<Payment | null> {
  const result = await pool.query<Payment>(
    `SELECT payment_id, rental_id, amount, payment_date, method, status, created_at
     FROM payments
     WHERE payment_id = $1`,
    [paymentId],
  );
  return result.rows[0] ?? null;
}

export async function createPayment(data: CreatePaymentInput): Promise<Payment> {
  const result = await pool.query<Payment>(
    `INSERT INTO payments (rental_id, amount, payment_date, method, status)
     VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4, $5)
     RETURNING payment_id, rental_id, amount, payment_date, method, status, created_at`,
    [
      data.rental_id,
      data.amount,
      data.payment_date ?? null,
      data.method,
      data.status ?? 'completed',
    ],
  );
  const created = result.rows[0];
  if (!created) {
    throw new Error('Failed to insert payment.');
  }
  return created;
}

export async function updatePayment(
  paymentId: number,
  data: UpdatePaymentInput,
): Promise<Payment | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (data.amount !== undefined) {
    fields.push(`amount = $${idx++}`);
    values.push(data.amount);
  }
  if (data.payment_date !== undefined) {
    fields.push(`payment_date = $${idx++}::date`);
    values.push(data.payment_date);
  }
  if (data.method !== undefined) {
    fields.push(`method = $${idx++}`);
    values.push(data.method);
  }
  if (data.status !== undefined) {
    fields.push(`status = $${idx++}`);
    values.push(data.status);
  }

  if (fields.length === 0) {
    return findPaymentById(paymentId);
  }

  values.push(paymentId);

  const result = await pool.query<Payment>(
    `UPDATE payments
     SET ${fields.join(', ')}
     WHERE payment_id = $${idx}
     RETURNING payment_id, rental_id, amount, payment_date, method, status, created_at`,
    values,
  );
  return result.rows[0] ?? null;
}

export async function deletePayment(paymentId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM payments WHERE payment_id = $1`,
    [paymentId],
  );
  return (result.rowCount ?? 0) > 0;
}

