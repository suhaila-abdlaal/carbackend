// src/maintenance/maintenanceController.ts
import type { RequestHandler } from 'express';
import { parseId, parsePagination } from '../utils/validation.js';
import {
  addMaintenance,
  editMaintenance,
  getMaintenance,
  listMaintenance,
  parseMaintenanceFilters,
  removeMaintenance,
} from './maintenanceService.js';

export const getMaintenanceListController: RequestHandler = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    const filters = parseMaintenanceFilters(req.query);
    const result = await listMaintenance(pagination, filters);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
};

export const getMaintenanceByIdController: RequestHandler = async (req, res, next) => {
  try {
    const maintenanceId = parseId(req.params.id);
    const record = await getMaintenance(maintenanceId);
    return res.status(200).json({ data: record });
  } catch (error) {
    return next(error);
  }
};

export const createMaintenanceController: RequestHandler = async (req, res, next) => {
  try {
    const record = await addMaintenance(req.body);
    return res.status(201).json({ data: record });
  } catch (error) {
    return next(error);
  }
};

export const updateMaintenanceController: RequestHandler = async (req, res, next) => {
  try {
    const maintenanceId = parseId(req.params.id);
    const record = await editMaintenance(maintenanceId, req.body);
    return res.status(200).json({ data: record });
  } catch (error) {
    return next(error);
  }
};

export const deleteMaintenanceController: RequestHandler = async (req, res, next) => {
  try {
    const maintenanceId = parseId(req.params.id);
    await removeMaintenance(maintenanceId);
    return res.status(200).json({ message: 'Maintenance record deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};

