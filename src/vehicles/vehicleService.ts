import { z } from 'zod';
import { findCategoryById } from '../categories/categoryRepository.js';
import { HttpError } from '../errors/httpError.js';
import type { PaginatedResult, PaginationParams } from '../utils/validation.js';
import {
  createVehicle,
  deleteVehicle,
  findAllVehicles,
  findVehicleById,
  findVehicleByLicensePlate,
  updateVehicle,
  type Vehicle,
  type VehicleFilters,
  type VehicleStatus,
} from './vehicleRepository.js';

const vehicleStatusSchema = z.enum(['available', 'rented', 'maintenance']);

export const vehicleFilterSchema = z.object({
  category_id: z.coerce.number().int().positive().optional(),
  status: vehicleStatusSchema.optional(),
});

export const createVehicleSchema = z.object({
  category_id: z.coerce.number().int().positive('Category ID must be a positive integer'),
  make: z.string().trim().min(1, 'Make is required').max(60),
  model: z.string().trim().min(1, 'Model is required').max(60),
  year: z.coerce
    .number()
    .int()
    .min(1980, 'Year must be 1980 or later')
    .max(2028, 'Year cannot be in the distant future'),
  license_plate: z.string().trim().min(2, 'License plate is required').max(25),
  status: vehicleStatusSchema.optional(),
});

export const updateVehicleSchema = z
  .object({
    category_id: z.coerce.number().int().positive().optional(),
    make: z.string().trim().min(1).max(60).optional(),
    model: z.string().trim().min(1).max(60).optional(),
    year: z.coerce.number().int().min(1980).max(2028).optional(),
    license_plate: z.string().trim().min(2).max(25).optional(),
    status: vehicleStatusSchema.optional(),
  })
  .refine(
    (data) =>
      data.category_id !== undefined ||
      data.make !== undefined ||
      data.model !== undefined ||
      data.year !== undefined ||
      data.license_plate !== undefined ||
      data.status !== undefined,
    { message: 'At least one field must be provided for update.' },
  );

export function parseVehicleFilters(query: unknown): VehicleFilters {
  const parsed = vehicleFilterSchema.safeParse(query);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid vehicle filter parameters.');
  }
  const filters: VehicleFilters = {};
  if (parsed.data.category_id !== undefined) {
    filters.category_id = parsed.data.category_id;
  }
  if (parsed.data.status !== undefined) {
    filters.status = parsed.data.status as VehicleStatus;
  }
  return filters;
}

export async function listVehicles(
  pagination: PaginationParams,
  filters: VehicleFilters,
): Promise<PaginatedResult<Vehicle>> {
  const { rows, total } = await findAllVehicles(pagination, filters);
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

export async function getVehicle(vehicleId: number): Promise<Vehicle> {
  const vehicle = await findVehicleById(vehicleId);
  if (!vehicle) {
    throw new HttpError(404, 'Vehicle not found.');
  }
  return vehicle;
}

export async function addVehicle(input: unknown): Promise<Vehicle> {
  const parsed = createVehicleSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid vehicle data.');
  }

  const category = await findCategoryById(parsed.data.category_id);
  if (!category) {
    throw new HttpError(404, 'Referenced category not found.');
  }

  const existingPlate = await findVehicleByLicensePlate(parsed.data.license_plate);
  if (existingPlate) {
    throw new HttpError(409, 'License plate is already registered.');
  }

  return createVehicle(parsed.data);
}

export async function editVehicle(vehicleId: number, input: unknown): Promise<Vehicle> {
  const parsed = updateVehicleSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid vehicle update data.');
  }

  const existing = await findVehicleById(vehicleId);
  if (!existing) {
    throw new HttpError(404, 'Vehicle not found.');
  }

  if (parsed.data.category_id !== undefined) {
    const category = await findCategoryById(parsed.data.category_id);
    if (!category) {
      throw new HttpError(404, 'Referenced category not found.');
    }
  }

  if (parsed.data.license_plate !== undefined) {
    const duplicatePlate = await findVehicleByLicensePlate(parsed.data.license_plate);
    if (duplicatePlate && duplicatePlate.vehicle_id !== vehicleId) {
      throw new HttpError(409, 'License plate is already registered.');
    }
  }

  const updated = await updateVehicle(vehicleId, parsed.data);
  if (!updated) {
    throw new HttpError(404, 'Vehicle not found.');
  }
  return updated;
}

export async function removeVehicle(vehicleId: number): Promise<void> {
  try {
    const deleted = await deleteVehicle(vehicleId);
    if (!deleted) {
      throw new HttpError(404, 'Vehicle not found.');
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23503'
    ) {
      throw new HttpError(409, 'Cannot delete vehicle because it has rental or maintenance records.');
    }
    throw error;
  }
}