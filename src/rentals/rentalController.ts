
import type { RequestHandler } from 'express';
import { parseId, parsePagination } from '../utils/validation.js';
import {
  addRental,
  editRental,
  getRental,
  listRentals,
  parseRentalFilters,
  removeRental,
} from './rentalService.js';

export const getRentalsController: RequestHandler = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    const filters = parseRentalFilters(req.query);
    const result = await listRentals(pagination, filters);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
};

export const getRentalByIdController: RequestHandler = async (req, res, next) => {
  try {
    const rentalId = parseId(req.params.id);
    const rental = await getRental(rentalId);
    return res.status(200).json({ data: rental });
  } catch (error) {
    return next(error);
  }
};

export const createRentalController: RequestHandler = async (req, res, next) => {
  try {
    const rental = await addRental(req.body);
    return res.status(201).json({ data: rental });
  } catch (error) {
    return next(error);
  }
};

export const updateRentalController: RequestHandler = async (req, res, next) => {
  try {
    const rentalId = parseId(req.params.id);
    const rental = await editRental(rentalId, req.body);
    return res.status(200).json({ data: rental });
  } catch (error) {
    return next(error);
  }
};

export const deleteRentalController: RequestHandler = async (req, res, next) => {
  try {
    const rentalId = parseId(req.params.id);
    await removeRental(rentalId);
    return res.status(200).json({ message: 'Rental deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};