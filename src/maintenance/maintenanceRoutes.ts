// src/maintenance/maintenanceRoutes.ts
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createMaintenanceController,
  deleteMaintenanceController,
  getMaintenanceByIdController,
  getMaintenanceListController,
  updateMaintenanceController,
} from './maintenanceController.js';

const router = Router();

router.get('/', requireAuth, getMaintenanceListController);
router.get('/:id', requireAuth, getMaintenanceByIdController);
router.post('/', requireAuth, createMaintenanceController);
router.patch('/:id', requireAuth, updateMaintenanceController);
router.delete('/:id', requireAuth, deleteMaintenanceController);

export default router;