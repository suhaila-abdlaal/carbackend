import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export type RentalStatus = 'active' | 'completed' | 'cancelled';

export interface Rental {
  rental_id: number;
  vehicle_id: number;
  customer_id: number;
  start_date: Date;
  end_date: Date;
  total_cost: string;
  status: RentalStatus;
  created_at: Date;
}

export interface RentalFilters {
  vehicle_id?: number | undefined;
  customer_id?: number | undefined;
  status?: RentalStatus | undefined;
}

export interface CreateRentalTxParams {
  vehicle_id: number;
  customer_id: number;
  start_date: string;
  end_date: string;
  total_cost: number;
}

export interface UpdateRentalInput {
  start_date?: string | undefined;
  end_date?: string | undefined;
  total_cost?: number | undefined;
  status?: RentalStatus | undefined;
}

function buildWhereClause(filters: RentalFilters): {
  clause: string;
  values: unknown[];
} {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (filters.vehicle_id !== undefined) {
    conditions.push(`vehicle_id = $${idx++}`);
    values.push(filters.vehicle_id);
  }
  if (filters.customer_id !== undefined) {
    conditions.push(`customer_id = $${idx++}`);
    values.push(filters.customer_id);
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
    `SELECT rental_id, vehicle_id, customer_id, start_date, end_date, total_cost, status, created_at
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
    `SELECT rental_id, vehicle_id, customer_id, start_date, end_date, total_cost, status, created_at
     FROM rentals
     WHERE rental_id = $1`,
    [rentalId],
  );
  return result.rows[0] ?? null;
}

export async function createRentalWithVehicleLock(
  params: CreateRentalTxParams,
): Promise<{ rental: Rental; dailyRate: number } | { error: 'VEHICLE_NOT_FOUND' | 'VEHICLE_UNAVAILABLE' }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const vehicleRes = await client.query<{
      vehicle_id: number;
      status: string;
      daily_rate: string;
    }>(
      `SELECT v.vehicle_id, v.status, c.daily_rate
       FROM vehicles v
       JOIN categories c ON c.category_id = v.category_id
       WHERE v.vehicle_id = $1
       FOR UPDATE`,
      [params.vehicle_id],
    );

    const vehicle = vehicleRes.rows[0];
    if (!vehicle) {
      await client.query('ROLLBACK');
      return { error: 'VEHICLE_NOT_FOUND' };
    }

    if (vehicle.status !== 'available') {
      await client.query('ROLLBACK');
      return { error: 'VEHICLE_UNAVAILABLE' };
    }

    const dailyRate = Number(vehicle.daily_rate);
    const rentalRes = await client.query<Rental>(
      `INSERT INTO rentals (vehicle_id, customer_id, start_date, end_date, total_cost, status)
       VALUES ($1, $2, $3::date, $4::date, $5, 'active')
       RETURNING rental_id, vehicle_id, customer_id, start_date, end_date, total_cost, status, created_at`,
      [
        params.vehicle_id,
        params.customer_id,
        params.start_date,
        params.end_date,
        params.total_cost,
      ],
    );

    await client.query(
      `UPDATE vehicles SET status = 'rented' WHERE vehicle_id = $1`,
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

    if (data.start_date !== undefined) {
      fields.push(`start_date = $${idx++}::date`);
      values.push(data.start_date);
    }
    if (data.end_date !== undefined) {
      fields.push(`end_date = $${idx++}::date`);
      values.push(data.end_date);
    }
    if (data.total_cost !== undefined) {
      fields.push(`total_cost = $${idx++}`);
      values.push(data.total_cost);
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
         RETURNING rental_id, vehicle_id, customer_id, start_date, end_date, total_cost, status, created_at`,
        values,
      );
      updatedRental = res.rows[0] ?? null;
    }

    if (
      updatedRental &&
      data.status !== undefined &&
      data.status !== currentRental.status &&
      (data.status === 'completed' || data.status === 'cancelled')
    ) {
      await client.query(
        `UPDATE vehicles SET status = 'available' WHERE vehicle_id = $1 AND status = 'rented'`,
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