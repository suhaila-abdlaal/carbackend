import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export interface Customer {
  customer_id: number;
  full_name: string;
  email: string;
  phone: string;
  driver_license: string;
  created_at: Date;
}

export interface CreateCustomerInput {
  full_name: string;
  email: string;
  phone: string;
  driver_license: string;
}

export interface UpdateCustomerInput {
  full_name?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  driver_license?: string | undefined;
}

export async function findAllCustomers(
  pagination: PaginationParams,
  search?: string,
): Promise<{ rows: Customer[]; total: number }> {
  const hasSearch = search !== undefined && search.trim().length > 0;
  const whereClause = hasSearch
    ? `WHERE full_name ILIKE $1 OR email ILIKE $1 OR driver_license ILIKE $1`
    : '';
  const filterValues = hasSearch ? [`%${search.trim()}%`] : [];

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM customers ${whereClause}`,
    filterValues,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const dataValues = [...filterValues, pagination.limit, pagination.offset];
  const limitParam = `$${filterValues.length + 1}`;
  const offsetParam = `$${filterValues.length + 2}`;

  const result = await pool.query<Customer>(
    `SELECT customer_id, full_name, email, phone, driver_license, created_at
     FROM customers
     ${whereClause}
     ORDER BY customer_id ASC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataValues,
  );

  return { rows: result.rows, total };
}

export async function findCustomerById(customerId: number): Promise<Customer | null> {
  const result = await pool.query<Customer>(
    `SELECT customer_id, full_name, email, phone, driver_license, created_at
     FROM customers
     WHERE customer_id = $1`,
    [customerId],
  );
  return result.rows[0] ?? null;
}

export async function findCustomerByEmail(email: string): Promise<Customer | null> {
  const result = await pool.query<Customer>(
    `SELECT customer_id, full_name, email, phone, driver_license, created_at
     FROM customers
     WHERE LOWER(email) = LOWER($1)`,
    [email.trim()],
  );
  return result.rows[0] ?? null;
}

export async function findCustomerByDriverLicense(driverLicense: string): Promise<Customer | null> {
  const result = await pool.query<Customer>(
    `SELECT customer_id, full_name, email, phone, driver_license, created_at
     FROM customers
     WHERE UPPER(driver_license) = UPPER($1)`,
    [driverLicense.trim()],
  );
  return result.rows[0] ?? null;
}

export async function createCustomer(data: CreateCustomerInput): Promise<Customer> {
  const result = await pool.query<Customer>(
    `INSERT INTO customers (full_name, email, phone, driver_license)
     VALUES ($1, $2, $3, $4)
     RETURNING customer_id, full_name, email, phone, driver_license, created_at`,
    [
      data.full_name.trim(),
      data.email.trim().toLowerCase(),
      data.phone.trim(),
      data.driver_license.trim().toUpperCase(),
    ],
  );
  const created = result.rows[0];
  if (!created) {
    throw new Error('Failed to insert customer.');
  }
  return created;
}

export async function updateCustomer(
  customerId: number,
  data: UpdateCustomerInput,
): Promise<Customer | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (data.full_name !== undefined) {
    fields.push(`full_name = $${idx++}`);
    values.push(data.full_name.trim());
  }
  if (data.email !== undefined) {
    fields.push(`email = $${idx++}`);
    values.push(data.email.trim().toLowerCase());
  }
  if (data.phone !== undefined) {
    fields.push(`phone = $${idx++}`);
    values.push(data.phone.trim());
  }
  if (data.driver_license !== undefined) {
    fields.push(`driver_license = $${idx++}`);
    values.push(data.driver_license.trim().toUpperCase());
  }

  if (fields.length === 0) {
    return findCustomerById(customerId);
  }

  values.push(customerId);

  const result = await pool.query<Customer>(
    `UPDATE customers
     SET ${fields.join(', ')}
     WHERE customer_id = $${idx}
     RETURNING customer_id, full_name, email, phone, driver_license, created_at`,
    values,
  );
  return result.rows[0] ?? null;
}

export async function deleteCustomer(customerId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM customers WHERE customer_id = $1`,
    [customerId],
  );
  return (result.rowCount ?? 0) > 0;
}