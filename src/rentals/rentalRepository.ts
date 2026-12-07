import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export type RentalStatus = 'Active' | 'Completed' | 'Overdue' | 'Cancelled';

export interface Rental {
  rental_id: number;
  customer_id: number;
  vehicle_id: number;
  pickup_date: Date;
  return_date: Date | null;
  total_amount: string;
  status: RentalStatus;
}

export interface RentalFilters {
  customer_id?: number | undefined;
  vehicle_id?: number | undefined;
  status?: RentalStatus | undefined;
}

export interface CreateRentalTxParams {
  customer_id: number;
  vehicle_id: number;
  pickup_date: string;
  return_date?: string | null | undefined;
  total_amount: number;
}

export interface UpdateRentalInput {
  pickup_date?: string | undefined;
  return_date?: string | null | undefined;
  total_amount?: number | undefined;
  status?: RentalStatus | undefined;
}

function buildWhereClause(filters: RentalFilters): {
  clause: string;
  values: unknown[];
} {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (filters.customer_id !== undefined) {
    conditions.push(`customer_id = $${idx++}`);
    values.push(filters.customer_id);
  }
  if (filters.vehicle_id !== undefined) {
    conditions.push(`vehicle_id = $${idx++}`);
    values.push(filters.vehicle_id);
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

export async function findAllRentals(
  pagination: PaginationParams,
  filters: RentalFilters,
): Promise<{ rows: Rental[]; total: number }> {
  const { clause, values } = buildWhereClause(filters);

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM rentals ${clause}`,
    values,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const dataValues = [...values, pagination.limit, pagination.offset];
  const limitParam = `$${values.length + 1}`;
  const offsetParam = `$${values.length + 2}`;

  const result = await pool.query<Rental>(
    `SELECT rental_id, customer_id, vehicle_id, pickup_date, return_date, total_amount, status
     FROM rentals
     ${clause}
     ORDER BY rental_id DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataValues,
  );

  return { rows: result.rows, total };
}

export async function findRentalById(rentalId: number): Promise<Rental | null> {
  const result = await pool.query<Rental>(
    `SELECT rental_id, customer_id, vehicle_id, pickup_date, return_date, total_amount, status
     FROM rentals
     WHERE rental_id = $1`,
    [rentalId],
  );
  return result.rows[0] ?? null;
}

export async function createRentalWithVehicleLock(
  params: CreateRentalTxParams,
): Promise<
  | { rental: Rental; dailyRate: number | null }
  | { error: 'VEHICLE_NOT_FOUND' | 'VEHICLE_UNAVAILABLE' }
> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const vehicleRes = await client.query<{
      vehicle_id: number;
      category_id: number;
      status: string;
    }>(
      `SELECT vehicle_id, category_id, status
       FROM vehicles
       WHERE vehicle_id = $1
       FOR UPDATE`,
      [params.vehicle_id],
    );

    const vehicle = vehicleRes.rows[0];
    if (!vehicle) {
      await client.query('ROLLBACK');
      return { error: 'VEHICLE_NOT_FOUND' };
    }

    if (vehicle.status !== 'Available') {
      await client.query('ROLLBACK');
      return { error: 'VEHICLE_UNAVAILABLE' };
    }

    const rateRes = await client.query<{ daily_rate?: string | number }>(
      `SELECT * FROM categories WHERE category_id = $1`,
      [vehicle.category_id],
    );
    const rawRate = rateRes.rows[0]?.daily_rate;
    const dailyRate =
      rawRate !== undefined && rawRate !== null && !Number.isNaN(Number(rawRate))
        ? Number(rawRate)
        : null;

    const rentalRes = await client.query<Rental>(
      `INSERT INTO rentals (customer_id, vehicle_id, pickup_date, return_date, total_amount, status)
       VALUES ($1, $2, $3::date, $4::date, $5, 'Active')
       RETURNING rental_id, customer_id, vehicle_id, pickup_date, return_date, total_amount, status`,
      [
        params.customer_id,
        params.vehicle_id,
        params.pickup_date,
        params.return_date ?? null,
        params.total_amount,
      ],
    );

    await client.query(
      `UPDATE vehicles SET status = 'Rented' WHERE vehicle_id = $1`,
      [params.vehicle_id],
    );

    await client.query('COMMIT');

    const rental = rentalRes.rows[0];
    if (!rental) {
      throw new Error('Failed to insert rental.');
    }
    return { rental, dailyRate };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateRentalAndVehicleStatus(
  rentalId: number,
  currentRental: Rental,
  data: UpdateRentalInput,
): Promise<Rental | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (data.pickup_date !== undefined) {
      fields.push(`pickup_date = $${idx++}::date`);
      values.push(data.pickup_date);
    }
    if (data.return_date !== undefined) {
      fields.push(`return_date = $${idx++}::date`);
      values.push(data.return_date);
    }
    if (data.total_amount !== undefined) {
      fields.push(`total_amount = $${idx++}`);
      values.push(data.total_amount);
    }
    if (data.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(data.status);
    }

    let updatedRental: Rental | null = currentRental;

    if (fields.length > 0) {
      values.push(rentalId);
      const res = await client.query<Rental>(
        `UPDATE rentals
         SET ${fields.join(', ')}
         WHERE rental_id = $${idx}
         RETURNING rental_id, customer_id, vehicle_id, pickup_date, return_date, total_amount, status`,
        values,
      );
      updatedRental = res.rows[0] ?? null;
    }

    if (
      updatedRental &&
      data.status !== undefined &&
      data.status !== currentRental.status &&
      (data.status === 'Completed' || data.status === 'Cancelled')
    ) {
      await client.query(
        `UPDATE vehicles SET status = 'Available' WHERE vehicle_id = $1 AND status = 'Rented'`,
        [currentRental.vehicle_id],
      );
    }

    await client.query('COMMIT');
    return updatedRental;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteRental(rentalId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM rentals WHERE rental_id = $1`,
    [rentalId],
  );
  return (result.rowCount ?? 0) > 0;
}