import { z } from 'zod';
import { HttpError } from '../errors/httpError.js';

const positiveIdSchema = z.coerce.number().int().positive('ID must be a positive integer.');

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export function parseId(rawId: unknown): number {
  const parsed = positiveIdSchema.safeParse(rawId);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid ID.');
  }
  return parsed.data;
}

export function parsePagination(query: unknown): PaginationParams {
  const parsed = paginationSchema.safeParse(query);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid pagination parameters.');
  }
  const { page, limit } = parsed.data;
  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}