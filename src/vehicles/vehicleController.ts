// src/vehicles/vehicleController.ts
import type { RequestHandler } from 'express';
import { parseId, parsePagination } from '../utils/validation.js';
import {
  addVehicle,
  editVehicle,
  getVehicle,
  listVehicles,
  parseVehicleFilters,
  removeVehicle,
} from './vehicleService.js';

export const getVehiclesController: RequestHandler = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    const filters = parseVehicleFilters(req.query);
    const result = await listVehicles(pagination, filters);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
};

export const getVehicleByIdController: RequestHandler = async (req, res, next) => {
  try {
    const vehicleId = parseId(req.params.id);
    const vehicle = await getVehicle(vehicleId);
    return res.status(200).json({ data: vehicle });
  } catch (error) {
    return next(error);
  }
};

export const createVehicleController: RequestHandler = async (req, res, next) => {
  try {
    const vehicle = await addVehicle(req.body);
    return res.status(201).json({ data: vehicle });
  } catch (error) {
    return next(error);
  }
};

export const updateVehicleController: RequestHandler = async (req, res, next) => {
  try {
    const vehicleId = parseId(req.params.id);
    const vehicle = await editVehicle(vehicleId, req.body);
    return res.status(200).json({ data: vehicle });
  } catch (error) {
    return next(error);
  }
};

export const deleteVehicleController: RequestHandler = async (req, res, next) => {
  try {
    const vehicleId = parseId(req.params.id);
    await removeVehicle(vehicleId);
    return res.status(200).json({ message: 'Vehicle deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};