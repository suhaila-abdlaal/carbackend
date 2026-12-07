import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export interface Customer {
  customer_id: number;
  full_name: string;
  phone: string;
  license_no: string;
}

export interface CreateCustomerInput {
  full_name: string;
  phone: string;
  license_no: string;
}

export interface UpdateCustomerInput {
  full_name?: string | undefined;
  phone?: string | undefined;
  license_no?: string | undefined;
}

export async function findAllCustomers(
  pagination: PaginationParams,
  search?: string,
): Promise<{ rows: Customer[]; total: number }> {
  const hasSearch = search !== undefined && search.trim().length > 0;
  const whereClause = hasSearch
    ? `WHERE full_name ILIKE $1 OR phone ILIKE $1 OR license_no ILIKE $1`
    : '';
  const values = hasSearch ? [`%${search.trim()}%`] : [];

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM customers ${whereClause}`,
    values,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const dataValues = [...values, pagination.limit, pagination.offset];
  const limitParam = `$${values.length + 1}`;
  const offsetParam = `$${values.length + 2}`;

  const result = await pool.query<Customer>(
    `SELECT customer_id, full_name, phone, license_no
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
    `SELECT customer_id, full_name, phone, license_no
     FROM customers
     WHERE customer_id = $1`,
    [customerId],
  );
  return result.rows[0] ?? null;
}

export async function findCustomerByLicenseNo(licenseNo: string): Promise<Customer | null> {
  const result = await pool.query<Customer>(
    `SELECT customer_id, full_name, phone, license_no
     FROM customers
     WHERE UPPER(license_no) = UPPER($1)`,
    [licenseNo.trim()],
  );
  return result.rows[0] ?? null;
}

export async function createCustomer(data: CreateCustomerInput): Promise<Customer> {
  const result = await pool.query<Customer>(
    `INSERT INTO customers (full_name, phone, license_no)
     VALUES ($1, $2, $3)
     RETURNING customer_id, full_name, phone, license_no`,
    [
      data.full_name.trim(),
      data.phone.trim(),
      data.license_no.trim().toUpperCase(),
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
  if (data.phone !== undefined) {
    fields.push(`phone = $${idx++}`);
    values.push(data.phone.trim());
  }
  if (data.license_no !== undefined) {
    fields.push(`license_no = $${idx++}`);
    values.push(data.license_no.trim().toUpperCase());
  }

  if (fields.length === 0) {
    return findCustomerById(customerId);
  }

  values.push(customerId);

  const result = await pool.query<Customer>(
    `UPDATE customers
     SET ${fields.join(', ')}
     WHERE customer_id = $${idx}
     RETURNING customer_id, full_name, phone, license_no`,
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