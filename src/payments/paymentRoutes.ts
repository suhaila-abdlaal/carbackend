// src/payments/paymentRoutes.ts
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createPaymentController,
  deletePaymentController,
  getPaymentByIdController,
  getPaymentsController,
  updatePaymentController,
} from './paymentController.js';

const router = Router();

router.get('/', requireAuth, getPaymentsController);
router.get('/:id', requireAuth, getPaymentByIdController);
router.post('/', requireAuth, createPaymentController);
router.patch('/:id', requireAuth, updatePaymentController);
router.delete('/:id', requireAuth, deletePaymentController);

export default router;
