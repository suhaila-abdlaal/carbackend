// src/categories/categoryController.ts
import type { RequestHandler } from 'express';
import { parseId, parsePagination } from '../utils/validation.js';
import {
  addCategory,
  editCategory,
  getCategory,
  listCategories,
  removeCategory,
} from './categoryService.js';

export const getCategoriesController: RequestHandler = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    const result = await listCategories(pagination);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
};

export const getCategoryByIdController: RequestHandler = async (req, res, next) => {
  try {
    const categoryId = parseId(req.params.id);
    const category = await getCategory(categoryId);
    return res.status(200).json({ data: category });
  } catch (error) {
    return next(error);
  }
};

export const createCategoryController: RequestHandler = async (req, res, next) => {
  try {
    const category = await addCategory(req.body);
    return res.status(201).json({ data: category });
  } catch (error) {
    return next(error);
  }
};

export const updateCategoryController: RequestHandler = async (req, res, next) => {
  try {
    const categoryId = parseId(req.params.id);
    const category = await editCategory(categoryId, req.body);
    return res.status(200).json({ data: category });
  } catch (error) {
    return next(error);
  }
};

export const deleteCategoryController: RequestHandler = async (req, res, next) => {
  try {
    const categoryId = parseId(req.params.id);
    await removeCategory(categoryId);
    return res.status(200).json({ message: 'Category deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};