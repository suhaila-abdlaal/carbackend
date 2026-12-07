import { z } from 'zod';
import { findCustomerById } from '../customers/customerRepository.js';
import { HttpError } from '../errors/httpError.js';
import type { PaginatedResult, PaginationParams } from '../utils/validation.js';
import { findVehicleById } from '../vehicles/vehicleRepository.js';
import {
  createRentalWithVehicleLock,
  deleteRental,
  findAllRentals,
  findRentalById,
  updateRentalAndVehicleStatus,
  type Rental,
  type RentalFilters,
  type RentalStatus,
} from './rentalRepository.js';

const rentalStatusSchema = z.enum(['active', 'completed', 'cancelled']);
const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const rentalFilterSchema = z.object({
  vehicle_id: z.coerce.number().int().positive().optional(),
  customer_id: z.coerce.number().int().positive().optional(),
  status: rentalStatusSchema.optional(),
});

export const createRentalSchema = z
  .object({
    vehicle_id: z.coerce.number().int().positive('Vehicle ID must be a positive integer'),
    customer_id: z.coerce.number().int().positive('Customer ID must be a positive integer'),
    start_date: isoDateSchema,
    end_date: isoDateSchema,
  })
  .refine((data) => data.end_date >= data.start_date, {
    message: 'End date must be on or after start date.',
    path: ['end_date'],
  });

export const updateRentalSchema = z
  .object({
    start_date: isoDateSchema.optional(),
    end_date: isoDateSchema.optional(),
    total_cost: z.coerce.number().min(0, 'Total cost cannot be negative').optional(),
    status: rentalStatusSchema.optional(),
  })
  .refine(
    (data) =>
      data.start_date !== undefined ||
      data.end_date !== undefined ||
      data.total_cost !== undefined ||
      data.status !== undefined,
    { message: 'At least one field must be provided for update.' },
  );

function calculateRentalCost(startDateStr: string, endDateStr: string, dailyRate: number): number {
  const start = new Date(`${startDateStr}T00:00:00Z`).getTime();
  const end = new Date(`${endDateStr}T00:00:00Z`).getTime();
  const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
  const billableDays = Math.max(1, diffDays);
  return Number((billableDays * dailyRate).toFixed(2));
}

export function parseRentalFilters(query: unknown): RentalFilters {
  const parsed = rentalFilterSchema.safeParse(query);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid rental filter parameters.');
  }
  const filters: RentalFilters = {};
  if (parsed.data.vehicle_id !== undefined) {
    filters.vehicle_id = parsed.data.vehicle_id;
  }
  if (parsed.data.customer_id !== undefined) {
    filters.customer_id = parsed.data.customer_id;
  }
  if (parsed.data.status !== undefined) {
    filters.status = parsed.data.status as RentalStatus;
  }
  return filters;
}

export async function listRentals(
  pagination: PaginationParams,
  filters: RentalFilters,
): Promise<PaginatedResult<Rental>> {
  const { rows, total } = await findAllRentals(pagination, filters);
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

export async function getRental(rentalId: number): Promise<Rental> {
  const rental = await findRentalById(rentalId);
  if (!rental) {
    throw new HttpError(404, 'Rental not found.');
  }
  return rental;
}

export async function addRental(input: unknown): Promise<Rental> {
  const parsed = createRentalSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid rental data.');
  }

  const customer = await findCustomerById(parsed.data.customer_id);
  if (!customer) {
    throw new HttpError(404, 'Referenced customer not found.');
  }

  const vehicleCheck = await findVehicleById(parsed.data.vehicle_id);
  if (!vehicleCheck) {
    throw new HttpError(404, 'Referenced vehicle not found.');
  }
  if (vehicleCheck.status !== 'available') {
    throw new HttpError(409, `Vehicle is currently ${vehicleCheck.status} and cannot be rented.`);
  }

  // Compute preliminary cost using category daily rate inside tx by passing estimated cost
  const preliminaryCost = calculateRentalCost(parsed.data.start_date, parsed.data.end_date, 1);
  const txResult = await createRentalWithVehicleLock({
    vehicle_id: parsed.data.vehicle_id,
    customer_id: parsed.data.customer_id,
    start_date: parsed.data.start_date,
    end_date: parsed.data.end_date,
    total_cost: preliminaryCost,
  });

  if ('error' in txResult) {
    if (txResult.error === 'VEHICLE_NOT_FOUND') {
      throw new HttpError(404, 'Referenced vehicle not found.');
    }
    throw new HttpError(409, 'Vehicle is not available for rental.');
  }

  const actualCost = calculateRentalCost(
    parsed.data.start_date,
    parsed.data.end_date,
    txResult.dailyRate,
  );

  if (actualCost !== Number(txResult.rental.total_cost)) {
    const updated = await updateRentalAndVehicleStatus(
      txResult.rental.rental_id,
      txResult.rental,
      { total_cost: actualCost },
    );
    if (updated) {
      return updated;
    }
  }

  return txResult.rental;
}

export async function editRental(rentalId: number, input: unknown): Promise<Rental> {
  const parsed = updateRentalSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid rental update data.');
  }

  const existing = await findRentalById(rentalId);
  if (!existing) {
    throw new HttpError(404, 'Rental not found.');
  }

  const effectiveStart =
    parsed.data.start_date ?? existing.start_date.toISOString().slice(0, 10);
  const effectiveEnd =
    parsed.data.end_date ?? existing.end_date.toISOString().slice(0, 10);

  if (effectiveEnd < effectiveStart) {
    throw new HttpError(400, 'End date must be on or after start date.');
  }

  const updated = await updateRentalAndVehicleStatus(rentalId, existing, parsed.data);
  if (!updated) {
    throw new HttpError(404, 'Rental not found.');
  }
  return updated;
}

export async function removeRental(rentalId: number): Promise<void> {
  try {
    const deleted = await deleteRental(rentalId);
    if (!deleted) {
      throw new HttpError(404, 'Rental not found.');
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23503'
    ) {
      throw new HttpError(409, 'Cannot delete rental because payments reference it.');
    }
    throw error;
  }
}

