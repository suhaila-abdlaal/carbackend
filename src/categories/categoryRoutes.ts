// src/categories/categoryRoutes.ts
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createCategoryController,
  deleteCategoryController,
  getCategoriesController,
  getCategoryByIdController,
  updateCategoryController,
} from './categoryController.js';

const router = Router();

router.get('/', requireAuth, getCategoriesController);
router.get('/:id', requireAuth, getCategoryByIdController);
router.post('/', requireAuth, createCategoryController);
router.patch('/:id', requireAuth, updateCategoryController);
router.delete('/:id', requireAuth, deleteCategoryController);

export default router;