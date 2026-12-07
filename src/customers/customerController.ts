// src/customers/customerController.ts
import type { RequestHandler } from 'express';
import { parseId, parsePagination } from '../utils/validation.js';
import {
  addCustomer,
  editCustomer,
  getCustomer,
  listCustomers,
  removeCustomer,
} from './customerService.js';

export const getCustomersController: RequestHandler = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const result = await listCustomers(pagination, search);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
};

export const getCustomerByIdController: RequestHandler = async (req, res, next) => {
  try {
    const customerId = parseId(req.params.id);
    const customer = await getCustomer(customerId);
    return res.status(200).json({ data: customer });
  } catch (error) {
    return next(error);
  }
};

export const createCustomerController: RequestHandler = async (req, res, next) => {
  try {
    const customer = await addCustomer(req.body);
    return res.status(201).json({ data: customer });
  } catch (error) {
    return next(error);
  }
};

export const updateCustomerController: RequestHandler = async (req, res, next) => {
  try {
    const customerId = parseId(req.params.id);
    const customer = await editCustomer(customerId, req.body);
    return res.status(200).json({ data: customer });
  } catch (error) {
    return next(error);
  }
};

export const deleteCustomerController: RequestHandler = async (req, res, next) => {
  try {
    const customerId = parseId(req.params.id);
    await removeCustomer(customerId);
    return res.status(200).json({ message: 'Customer deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};