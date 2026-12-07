import { z } from 'zod';
import { HttpError } from '../errors/httpError.js';
import type { PaginatedResult, PaginationParams } from '../utils/validation.js';
import {
  createCustomer,
  deleteCustomer,
  findAllCustomers,
  findCustomerByDriverLicense,
  findCustomerByEmail,
  findCustomerById,
  updateCustomer,
  type Customer,
} from './customerRepository.js';

export const createCustomerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Invalid email format').max(255),
  phone: z.string().trim().min(6, 'Phone number is too short').max(30),
  driver_license: z.string().trim().min(4, 'Driver license is required').max(50),
});

export const updateCustomerSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email('Invalid email format').max(255).optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    driver_license: z.string().trim().min(4).max(50).optional(),
  })
  .refine(
    (data) =>
      data.full_name !== undefined ||
      data.email !== undefined ||
      data.phone !== undefined ||
      data.driver_license !== undefined,
    { message: 'At least one field must be provided for update.' },
  );

export async function listCustomers(
  pagination: PaginationParams,
  search?: string,
): Promise<PaginatedResult<Customer>> {
  const { rows, total } = await findAllCustomers(pagination, search);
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

export async function getCustomer(customerId: number): Promise<Customer> {
  const customer = await findCustomerById(customerId);
  if (!customer) {
    throw new HttpError(404, 'Customer not found.');
  }
  return customer;
}

export async function addCustomer(input: unknown): Promise<Customer> {
  const parsed = createCustomerSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid customer data.');
  }

  const existingEmail = await findCustomerByEmail(parsed.data.email);
  if (existingEmail) {
    throw new HttpError(409, 'A customer with this email already exists.');
  }

  const existingLicense = await findCustomerByDriverLicense(parsed.data.driver_license);
  if (existingLicense) {
    throw new HttpError(409, 'A customer with this driver license already exists.');
  }

  return createCustomer(parsed.data);
}

export async function editCustomer(customerId: number, input: unknown): Promise<Customer> {
  const parsed = updateCustomerSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid customer update data.');
  }

  const existing = await findCustomerById(customerId);
  if (!existing) {
    throw new HttpError(404, 'Customer not found.');
  }

  if (parsed.data.email !== undefined) {
    const duplicateEmail = await findCustomerByEmail(parsed.data.email);
    if (duplicateEmail && duplicateEmail.customer_id !== customerId) {
      throw new HttpError(409, 'A customer with this email already exists.');
    }
  }

  if (parsed.data.driver_license !== undefined) {
    const duplicateLicense = await findCustomerByDriverLicense(parsed.data.driver_license);
    if (duplicateLicense && duplicateLicense.customer_id !== customerId) {
      throw new HttpError(409, 'A customer with this driver license already exists.');
    }
  }

  const updated = await updateCustomer(customerId, parsed.data);
  if (!updated) {
    throw new HttpError(404, 'Customer not found.');
  }
  return updated;
}

export async function removeCustomer(customerId: number): Promise<void> {
  try {
    const deleted = await deleteCustomer(customerId);
    if (!deleted) {
      throw new HttpError(404, 'Customer not found.');
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23503'
    ) {
      throw new HttpError(409, 'Cannot delete customer because they have rental records.');
    }
    throw error;
  }
}
