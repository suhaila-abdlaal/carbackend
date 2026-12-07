// src/customers/customerRoutes.ts
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createCustomerController,
  deleteCustomerController,
  getCustomerByIdController,
  getCustomersController,
  updateCustomerController,
} from './customerController.js';

const router = Router();

router.get('/', requireAuth, getCustomersController);
router.get('/:id', requireAuth, getCustomerByIdController);
router.post('/', requireAuth, createCustomerController);
router.patch('/:id', requireAuth, updateCustomerController);
router.delete('/:id', requireAuth, deleteCustomerController);

export default router;