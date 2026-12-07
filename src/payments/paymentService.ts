import { z } from 'zod';
import { HttpError } from '../errors/httpError.js';
import { findRentalById } from '../rentals/rentalRepository.js';
import type { PaginatedResult, PaginationParams } from '../utils/validation.js';
import {
  createPayment,
  deletePayment,
  findAllPayments,
  findPaymentById,
  updatePayment,
  type Payment,
  type PaymentFilters,
  type PaymentMethod,
} from './paymentRepository.js';

const paymentMethodSchema = z.enum(['Cash', 'Card', 'Transfer']);

export const paymentFilterSchema = z.object({
  rental_id: z.coerce.number().int().positive().optional(),
  method: paymentMethodSchema.optional(),
});

export const createPaymentSchema = z.object({
  rental_id: z.coerce.number().int().positive('Rental ID must be a positive integer'),
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  method: paymentMethodSchema,
});

export const updatePaymentSchema = z
  .object({
    amount: z.coerce.number().positive('Payment amount must be greater than 0').optional(),
    method: paymentMethodSchema.optional(),
  })
  .refine(
    (data) => data.amount !== undefined || data.method !== undefined,
    { message: 'At least one field must be provided for update.' },
  );

export function parsePaymentFilters(query: unknown): PaymentFilters {
  const parsed = paymentFilterSchema.safeParse(query);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid payment filter parameters.');
  }
  const filters: PaymentFilters = {};
  if (parsed.data.rental_id !== undefined) {
    filters.rental_id = parsed.data.rental_id;
  }
  if (parsed.data.method !== undefined) {
    filters.method = parsed.data.method as PaymentMethod;
  }
  return filters;
}

export async function listPayments(
  pagination: PaginationParams,
  filters: PaymentFilters,
): Promise<PaginatedResult<Payment>> {
  const { rows, total } = await findAllPayments(pagination, filters);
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

export async function getPayment(paymentId: number): Promise<Payment> {
  const payment = await findPaymentById(paymentId);
  if (!payment) {
    throw new HttpError(404, 'Payment not found.');
  }
  return payment;
}

export async function addPayment(input: unknown): Promise<Payment> {
  const parsed = createPaymentSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid payment data.');
  }

  const rental = await findRentalById(parsed.data.rental_id);
  if (!rental) {
    throw new HttpError(404, 'Referenced rental not found.');
  }

  return createPayment(parsed.data);
}

export async function editPayment(paymentId: number, input: unknown): Promise<Payment> {
  const parsed = updatePaymentSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid payment update data.');
  }

  const existing = await findPaymentById(paymentId);
  if (!existing) {
    throw new HttpError(404, 'Payment not found.');
  }

  const updated = await updatePayment(paymentId, parsed.data);
  if (!updated) {
    throw new HttpError(404, 'Payment not found.');
  }
  return updated;
}

export async function removePayment(paymentId: number): Promise<void> {
  const deleted = await deletePayment(paymentId);
  if (!deleted) {
    throw new HttpError(404, 'Payment not found.');
  }
}