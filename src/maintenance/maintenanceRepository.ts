import { pool } from '../db/database.js';
import type { PaginationParams } from '../utils/validation.js';

export type MaintenanceStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export interface MaintenanceRecord {
  maintenance_id: number;
  vehicle_id: number;
  description: string;
  cost: string;
  maintenance_date: Date;
  status: MaintenanceStatus;
  created_at: Date;
}

export interface MaintenanceFilters {
  vehicle_id?: number | undefined;
  status?: MaintenanceStatus | undefined;
}

export interface CreateMaintenanceInput {
  vehicle_id: number;
  description: string;
  cost: number;
  maintenance_date?: string | undefined;
  status?: MaintenanceStatus | undefined;
}

export interface UpdateMaintenanceInput {
  description?: string | undefined;
  cost?: number | undefined;
  maintenance_date?: string | undefined;
  status?: MaintenanceStatus | undefined;
}

function buildWhereClause(filters: MaintenanceFilters): {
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
  if (filters.status !== undefined) {
    conditions.push(`status = $${idx++}`);
    values.push(filters.status);
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
  };
}

export async function findAllMaintenance(
  pagination: PaginationParams,
  filters: MaintenanceFilters,
): Promise<{ rows: MaintenanceRecord[]; total: number }> {
  const { clause, values } = buildWhereClause(filters);

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM maintenance ${clause}`,
    values,
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const dataValues = [...values, pagination.limit, pagination.offset];
  const limitParam = `$${values.length + 1}`;
  const offsetParam = `$${values.length + 2}`;

  const result = await pool.query<MaintenanceRecord>(
    `SELECT maintenance_id, vehicle_id, description, cost, maintenance_date, status, created_at
     FROM maintenance
     ${clause}
     ORDER BY maintenance_id DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataValues,
  );

  return { rows: result.rows, total };
}

export async function findMaintenanceById(
  maintenanceId: number,
): Promise<MaintenanceRecord | null> {
  const result = await pool.query<MaintenanceRecord>(
    `SELECT maintenance_id, vehicle_id, description, cost, maintenance_date, status, created_at
     FROM maintenance
     WHERE maintenance_id = $1`,
    [maintenanceId],
  );
  return result.rows[0] ?? null;
}

export async function createMaintenanceWithVehicleLock(
  data: CreateMaintenanceInput,
): Promise<
  | { record: MaintenanceRecord }
  | { error: 'VEHICLE_NOT_FOUND' | 'VEHICLE_RENTED' }
> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const vehicleRes = await client.query<{ vehicle_id: number; status: string }>(
      `SELECT vehicle_id, status
       FROM vehicles
       WHERE vehicle_id = $1
       FOR UPDATE`,
      [data.vehicle_id],
    );

    const vehicle = vehicleRes.rows[0];
    if (!vehicle) {
      await client.query('ROLLBACK');
      return { error: 'VEHICLE_NOT_FOUND' };
    }

    if (vehicle.status === 'rented') {
      await client.query('ROLLBACK');
      return { error: 'VEHICLE_RENTED' };
    }

    const status: MaintenanceStatus = data.status ?? 'in_progress';

    const insertRes = await client.query<MaintenanceRecord>(
      `INSERT INTO maintenance (vehicle_id, description, cost, maintenance_date, status)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5)
       RETURNING maintenance_id, vehicle_id, description, cost, maintenance_date, status, created_at`,
      [
        data.vehicle_id,
        data.description.trim(),
        data.cost,
        data.maintenance_date ?? null,
        status,
      ],
    );

    if (status === 'in_progress' || status === 'scheduled') {
      await client.query(
        `UPDATE vehicles SET status = 'maintenance' WHERE vehicle_id = $1`,
        [data.vehicle_id],
      );
    }

    await client.query('COMMIT');

    const record = insertRes.rows[0];
    if (!record) {
      throw new Error('Failed to insert maintenance record.');
    }
    return { record };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateMaintenanceAndVehicleStatus(
  maintenanceId: number,
  currentRecord: MaintenanceRecord,
  data: UpdateMaintenanceInput,
): Promise<MaintenanceRecord | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (data.description !== undefined) {
      fields.push(`description = $${idx++}`);
      values.push(data.description.trim());
    }
    if (data.cost !== undefined) {
      fields.push(`cost = $${idx++}`);
      values.push(data.cost);
    }
    if (data.maintenance_date !== undefined) {
      fields.push(`maintenance_date = $${idx++}::date`);
      values.push(data.maintenance_date);
    }
    if (data.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(data.status);
    }

    let updatedRecord: MaintenanceRecord | null = currentRecord;

    if (fields.length > 0) {
      values.push(maintenanceId);
      const res = await client.query<MaintenanceRecord>(
        `UPDATE maintenance
         SET ${fields.join(', ')}
         WHERE maintenance_id = $${idx}
         RETURNING maintenance_id, vehicle_id, description, cost, maintenance_date, status, created_at`,
        values,
      );
      updatedRecord = res.rows[0] ?? null;
    }

    if (updatedRecord && data.status !== undefined && data.status !== currentRecord.status) {
      if (data.status === 'completed' || data.status === 'cancelled') {
        await client.query(
          `UPDATE vehicles
           SET status = 'available'
           WHERE vehicle_id = $1 AND status = 'maintenance'`,
          [currentRecord.vehicle_id],
        );
      } else if (data.status === 'in_progress' || data.status === 'scheduled') {
        await client.query(
          `UPDATE vehicles
           SET status = 'maintenance'
           WHERE vehicle_id = $1 AND status = 'available'`,
          [currentRecord.vehicle_id],
        );
      }
    }

    await client.query('COMMIT');
    return updatedRecord;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteMaintenance(maintenanceId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM maintenance WHERE maintenance_id = $1`,
    [maintenanceId],
  );
  return (result.rowCount ?? 0) > 0;
}

