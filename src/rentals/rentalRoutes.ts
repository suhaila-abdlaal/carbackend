// src/rentals/rentalRoutes.ts
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createRentalController,
  deleteRentalController,
  getRentalByIdController,
  getRentalsController,
  updateRentalController,
} from './rentalController.js';

const router = Router();

router.get('/', requireAuth, getRentalsController);
router.get('/:id', requireAuth, getRentalByIdController);
router.post('/', requireAuth, createRentalController);
router.patch('/:id', requireAuth, updateRentalController);
router.delete('/:id', requireAuth, deleteRentalController);

export default router;
