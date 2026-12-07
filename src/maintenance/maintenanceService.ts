import { z } from 'zod';
import { HttpError } from '../errors/httpError.js';
import type { PaginatedResult, PaginationParams } from '../utils/validation.js';
import {
  createMaintenanceWithVehicleLock,
  deleteMaintenance,
  findAllMaintenance,
  findMaintenanceById,
  updateMaintenanceAndVehicleStatus,
  type MaintenanceFilters,
  type MaintenanceRecord,
  type MaintenanceStatus,
} from './maintenanceRepository.js';

const maintenanceStatusSchema = z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']);
const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const maintenanceFilterSchema = z.object({
  vehicle_id: z.coerce.number().int().positive().optional(),
  status: maintenanceStatusSchema.optional(),
});

export const createMaintenanceSchema = z.object({
  vehicle_id: z.coerce.number().int().positive('Vehicle ID must be a positive integer'),
  description: z.string().trim().min(3, 'Description must be at least 3 characters').max(500),
  cost: z.coerce.number().min(0, 'Maintenance cost cannot be negative'),
  maintenance_date: isoDateSchema.optional(),
  status: maintenanceStatusSchema.optional(),
});

export const updateMaintenanceSchema = z
  .object({
    description: z.string().trim().min(3).max(500).optional(),
    cost: z.coerce.number().min(0, 'Maintenance cost cannot be negative').optional(),
    maintenance_date: isoDateSchema.optional(),
    status: maintenanceStatusSchema.optional(),
  })
  .refine(
    (data) =>
      data.description !== undefined ||
      data.cost !== undefined ||
      data.maintenance_date !== undefined ||
      data.status !== undefined,
    { message: 'At least one field must be provided for update.' },
  );

export function parseMaintenanceFilters(query: unknown): MaintenanceFilters {
  const parsed = maintenanceFilterSchema.safeParse(query);
  if (!parsed.success) {
    throw new HttpError(
      400,
      parsed.error.issues[0]?.message ?? 'Invalid maintenance filter parameters.',
    );
  }
  const filters: MaintenanceFilters = {};
  if (parsed.data.vehicle_id !== undefined) {
    filters.vehicle_id = parsed.data.vehicle_id;
  }
  if (parsed.data.status !== undefined) {
    filters.status = parsed.data.status as MaintenanceStatus;
  }
  return filters;
}

export async function listMaintenance(
  pagination: PaginationParams,
  filters: MaintenanceFilters,
): Promise<PaginatedResult<MaintenanceRecord>> {
  const { rows, total } = await findAllMaintenance(pagination, filters);
  return {
    data: rows,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

export async function getMaintenance(maintenanceId: number): Promise<MaintenanceRecord> {
  const record = await findMaintenanceById(maintenanceId);
  if (!record) {
    throw new HttpError(404, 'Maintenance record not found.');
  }
  return record;
}

export async function addMaintenance(input: unknown): Promise<MaintenanceRecord> {
  const parsed = createMaintenanceSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid maintenance data.');
  }

  const txResult = await createMaintenanceWithVehicleLock(parsed.data);
  if ('error' in txResult) {
    if (txResult.error === 'VEHICLE_NOT_FOUND') {
      throw new HttpError(404, 'Referenced vehicle not found.');
    }
    throw new HttpError(409, 'Cannot schedule maintenance while vehicle is currently rented.');
  }

  return txResult.record;
}

export async function editMaintenance(
  maintenanceId: number,
  input: unknown,
): Promise<MaintenanceRecord> {
  const parsed = updateMaintenanceSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid maintenance update data.');
  }

  const existing = await findMaintenanceById(maintenanceId);
  if (!existing) {
    throw new HttpError(404, 'Maintenance record not found.');
  }

  const updated = await updateMaintenanceAndVehicleStatus(maintenanceId, existing, parsed.data);
  if (!updated) {
    throw new HttpError(404, 'Maintenance record not found.');
  }
  return updated;
}

export async function removeMaintenance(maintenanceId: number): Promise<void> {
  const deleted = await deleteMaintenance(maintenanceId);
  if (!deleted) {
    throw new HttpError(404, 'Maintenance record not found.');
  }
}