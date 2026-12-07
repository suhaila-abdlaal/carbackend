import type { CookieOptions, RequestHandler } from 'express';
import {
  getCurrentUser,
  loginUser,
  registerUser,
} from './authService.js';

const cookieName = process.env.COOKIE_NAME ?? 'access_token';

function getCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

export const registerController: RequestHandler = async (req, res, next) => {
  try {
    const { user, token } = await registerUser(req.body);
    res.cookie(cookieName, token, getCookieOptions());
    return res.status(201).json({ user });
  } catch (error) {
    return next(error);
  }
};

export const loginController: RequestHandler = async (req, res, next) => {
  try {
    const { user, token } = await loginUser(req.body);
    res.cookie(cookieName, token, getCookieOptions());
    return res.status(200).json({ user });
  } catch (error) {
    return next(error);
  }
};

export const logoutController: RequestHandler = (_req, res, next) => {
  try {
    res.clearCookie(cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
    return res.status(200).json({ message: 'Logged out successfully.' });
  } catch (error) {
    return next(error);
  }
};

export const meController: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.user?.user_id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const user = await getCurrentUser(userId);
    return res.status(200).json({ user });
  } catch (error) {
    return next(error);
  }
};