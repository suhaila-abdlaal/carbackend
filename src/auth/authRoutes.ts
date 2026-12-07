import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  loginController,
  logoutController,
  meController,
  registerController,
} from './authController.js';

const router = Router();

router.post('/register', registerController);
router.post('/login', loginController);
router.post('/logout', logoutController);
router.get('/me', requireAuth, meController);

export default router;

