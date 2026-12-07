import type { RequestHandler } from 'express';
import { verifyAuthToken } from '../auth/authService.js';
import { HttpError } from '../errors/httpError.js';

declare global {
  namespace Express {
    interface Request {
      user?: {
        user_id: number;
      };
    }
  }
}

const cookieName = process.env.COOKIE_NAME ?? 'access_token';

export const requireAuth: RequestHandler = (req, _res, next) => {
  try {
    const token: unknown = req.cookies?.[cookieName];
    if (typeof token !== 'string' || token.length === 0) {
      throw new HttpError(401, 'Authentication required.');
    }

    const payload = verifyAuthToken(token);
    req.user = {
      user_id: payload.sub,
    };
    return next();
  } catch (error) {
    return next(error);
  }
};