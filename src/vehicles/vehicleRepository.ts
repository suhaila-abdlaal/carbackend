import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export type VehicleStatus = 'available' | 'rented' | 'maintenance';

export interface Vehicle {
  vehicle_id: number;
  category_id: number;
  make: string;
  model: string;
  year: number;
  license_plate: string;
  status: VehicleStatus;
  created_at: Date;
}

export interface VehicleFilters {
  category_id?: number | undefined;
  status?: VehicleStatus | undefined;
}

export interface CreateVehicleInput {
  category_id: number;
  make: string;
  model: string;
  year: number;
  license_plate: string;
  status?: VehicleStatus | undefined;
}

export interface UpdateVehicleInput {
  category_id?: number | undefined;
  make?: string | undefined;
  model?: string | undefined;
  year?: number | undefined;
  license_plate?: string | undefined;
  status?: VehicleStatus | undefined;
}

function buildWhereClause(filters: VehicleFilters): {
  clause: string;
  values: unknown[];
} {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (filters.category_id !== undefined) {
    conditions.push(`category_id = $${idx++}`);
    values.push(filters.category_id);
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

export async function findAllVehicles(
  pagination: PaginationParams,
  filters: VehicleFilters,
): Promise<{ rows: Vehicle[]; total: number }> {
  const { clause, values } = buildWhereClause(filters);

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM vehicles ${clause}`,
    values,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const dataValues = [...values, pagination.limit, pagination.offset];
  const limitParam = `$${values.length + 1}`;
  const offsetParam = `$${values.length + 2}`;

  const result = await pool.query<Vehicle>(
    `SELECT vehicle_id, category_id, make, model, year, license_plate, status, created_at
     FROM vehicles
     ${clause}
     ORDER BY vehicle_id ASC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataValues,
  );

  return { rows: result.rows, total };
}

export async function findVehicleById(vehicleId: number): Promise<Vehicle | null> {
  const result = await pool.query<Vehicle>(
    `SELECT vehicle_id, category_id, make, model, year, license_plate, status, created_at
     FROM vehicles
     WHERE vehicle_id = $1`,
    [vehicleId],
  );
  return result.rows[0] ?? null;
}

export async function findVehicleByLicensePlate(licensePlate: string): Promise<Vehicle | null> {
  const result = await pool.query<Vehicle>(
    `SELECT vehicle_id, category_id, make, model, year, license_plate, status, created_at
     FROM vehicles
     WHERE UPPER(license_plate) = UPPER($1)`,
    [licensePlate.trim()],
  );
  return result.rows[0] ?? null;
}

export async function createVehicle(data: CreateVehicleInput): Promise<Vehicle> {
  const result = await pool.query<Vehicle>(
    `INSERT INTO vehicles (category_id, make, model, year, license_plate, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING vehicle_id, category_id, make, model, year, license_plate, status, created_at`,
    [
      data.category_id,
      data.make.trim(),
      data.model.trim(),
      data.year,
      data.license_plate.trim().toUpperCase(),
      data.status ?? 'available',
    ],
  );
  const created = result.rows[0];
  if (!created) {
    throw new Error('Failed to insert vehicle.');
  }
  return created;
}

export async function updateVehicle(
  vehicleId: number,
  data: UpdateVehicleInput,
): Promise<Vehicle | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (data.category_id !== undefined) {
    fields.push(`category_id = $${idx++}`);
    values.push(data.category_id);
  }
  if (data.make !== undefined) {
    fields.push(`make = $${idx++}`);
    values.push(data.make.trim());
  }
  if (data.model !== undefined) {
    fields.push(`model = $${idx++}`);
    values.push(data.model.trim());
  }
  if (data.year !== undefined) {
    fields.push(`year = $${idx++}`);
    values.push(data.year);
  }
  if (data.license_plate !== undefined) {
    fields.push(`license_plate = $${idx++}`);
    values.push(data.license_plate.trim().toUpperCase());
  }
  if (data.status !== undefined) {
    fields.push(`status = $${idx++}`);
    values.push(data.status);
  }

  if (fields.length === 0) {
    return findVehicleById(vehicleId);
  }

  values.push(vehicleId);

  const result = await pool.query<Vehicle>(
    `UPDATE vehicles
     SET ${fields.join(', ')}
     WHERE vehicle_id = $${idx}
     RETURNING vehicle_id, category_id, make, model, year, license_plate, status, created_at`,
    values,
  );
  return result.rows[0] ?? null;
}

export async function deleteVehicle(vehicleId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM vehicles WHERE vehicle_id = $1`,
    [vehicleId],
  );
  return (result.rowCount ?? 0) > 0;
}