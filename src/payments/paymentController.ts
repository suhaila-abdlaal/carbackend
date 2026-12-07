// src/payments/paymentController.ts
import type { RequestHandler } from 'express';
import { parseId, parsePagination } from '../utils/validation.js';
import {
  addPayment,
  editPayment,
  getPayment,
  listPayments,
  parsePaymentFilters,
  removePayment,
} from './paymentService.js';

export const getPaymentsController: RequestHandler = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    const filters = parsePaymentFilters(req.query);
    const result = await listPayments(pagination, filters);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
};

export const getPaymentByIdController: RequestHandler = async (req, res, next) => {
  try {
    const paymentId = parseId(req.params.id);
    const payment = await getPayment(paymentId);
    return res.status(200).json({ data: payment });
  } catch (error) {
    return next(error);
  }
};

export const createPaymentController: RequestHandler = async (req, res, next) => {
  try {
    const payment = await addPayment(req.body);
    return res.status(201).json({ data: payment });
  } catch (error) {
    return next(error);
  }
};

export const updatePaymentController: RequestHandler = async (req, res, next) => {
  try {
    const paymentId = parseId(req.params.id);
    const payment = await editPayment(paymentId, req.body);
    return res.status(200).json({ data: payment });
  } catch (error) {
    return next(error);
  }
};

export const deletePaymentController: RequestHandler = async (req, res, next) => {
  try {
    const paymentId = parseId(req.params.id);
    await removePayment(paymentId);
    return res.status(200).json({ message: 'Payment deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};