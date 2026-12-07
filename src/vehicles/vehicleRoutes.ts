// src/vehicles/vehicleRoutes.ts
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createVehicleController,
  deleteVehicleController,
  getVehicleByIdController,
  getVehiclesController,
  updateVehicleController,
} from './vehicleController.js';

const router = Router();

router.get('/', requireAuth, getVehiclesController);
router.get('/:id', requireAuth, getVehicleByIdController);
router.post('/', requireAuth, createVehicleController);
router.patch('/:id', requireAuth, updateVehicleController);
router.delete('/:id', requireAuth, deleteVehicleController);

export default router;