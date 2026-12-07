import { z } from 'zod';
import { HttpError } from '../errors/httpError.js';
import type { PaginatedResult, PaginationParams } from '../utils/validation.js';
import {
  createCategory,
  deleteCategory,
  findAllCategories,
  findCategoryById,
  findCategoryByName,
  updateCategory,
  type Category,
} from './categoryRepository.js';

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80),
  daily_rate: z.coerce.number().positive('Daily rate must be greater than 0'),
  deposit_amount: z.coerce.number().min(0, 'Deposit amount cannot be negative'),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80).optional(),
    daily_rate: z.coerce.number().positive('Daily rate must be greater than 0').optional(),
    deposit_amount: z.coerce.number().min(0, 'Deposit amount cannot be negative').optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.daily_rate !== undefined ||
      data.deposit_amount !== undefined,
    { message: 'At least one field must be provided for update.' },
  );

export async function listCategories(
  pagination: PaginationParams,
): Promise<PaginatedResult<Category>> {
  const { rows, total } = await findAllCategories(pagination);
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

export async function getCategory(categoryId: number): Promise<Category> {
  const category = await findCategoryById(categoryId);
  if (!category) {
    throw new HttpError(404, 'Category not found.');
  }
  return category;
}

export async function addCategory(input: unknown): Promise<Category> {
  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid category data.');
  }

  const existing = await findCategoryByName(parsed.data.name);
  if (existing) {
    throw new HttpError(409, 'Category name already exists.');
  }

  return createCategory(parsed.data);
}

export async function editCategory(categoryId: number, input: unknown): Promise<Category> {
  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid category update data.');
  }

  const existing = await findCategoryById(categoryId);
  if (!existing) {
    throw new HttpError(404, 'Category not found.');
  }

  if (parsed.data.name !== undefined) {
    const duplicate = await findCategoryByName(parsed.data.name);
    if (duplicate && duplicate.category_id !== categoryId) {
      throw new HttpError(409, 'Category name already exists.');
    }
  }

  const updated = await updateCategory(categoryId, parsed.data);
  if (!updated) {
    throw new HttpError(404, 'Category not found.');
  }
  return updated;
}

export async function removeCategory(categoryId: number): Promise<void> {
  try {
    const deleted = await deleteCategory(categoryId);
    if (!deleted) {
      throw new HttpError(404, 'Category not found.');
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23503'
    ) {
      throw new HttpError(409, 'Cannot delete category because vehicles are assigned to it.');
    }
    throw error;
  }
}