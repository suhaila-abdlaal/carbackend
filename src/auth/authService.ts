import 'dotenv/config';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { HttpError } from '../errors/httpError.js';
import {
  createUser,
  findUserByEmail,
  findUserById,
  type PublicUser,
} from './authRepository.js';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET must be set.');
}

const jwtExpiresIn = process.env.JWT_EXPIRES_IN as SignOptions['expiresIn'] | undefined;

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Invalid email format').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

interface JwtPayload {
  sub: number;
}

// create a  signed jwt
export function signAuthToken(user: PublicUser): string {
  const payload: JwtPayload = {
    sub: user.user_id,
  };
  const options: SignOptions = {
    expiresIn: jwtExpiresIn ?? '1d',
  };
  return jwt.sign(payload, jwtSecret!, options);
}

export function verifyAuthToken(token: string): JwtPayload {
  try {
    const decoded = jwt.verify(token, jwtSecret!);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'number'
    ) {
      throw new HttpError(401, 'Invalid token payload.');
    }
    return { sub: decoded.sub };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, 'Invalid or expired token.');
  }
}

export async function registerUser(input: unknown): Promise<{ user: PublicUser; token: string }> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid registration data.');
  }

  const existing = await findUserByEmail(parsed.data.email);
  if (existing) {
    throw new HttpError(409, 'Email is already registered.');
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await createUser(parsed.data.full_name, parsed.data.email, passwordHash);
  const token = signAuthToken(user);

  return { user, token };
}

export async function loginUser(input: unknown): Promise<{ user: PublicUser; token: string }> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid login credentials.');
  }

  const userRecord = await findUserByEmail(parsed.data.email);
  if (!userRecord) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  const isMatch = await bcrypt.compare(parsed.data.password, userRecord.password_hash);
  if (!isMatch) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  const user: PublicUser = {
    user_id: userRecord.user_id,
    full_name: userRecord.full_name,
    email: userRecord.email,
    created_at: userRecord.created_at,
  };
  const token = signAuthToken(user);

  return { user, token };
}

export async function getCurrentUser(userId: number): Promise<PublicUser> {
  const user = await findUserById(userId);
  if (!user) {
    throw new HttpError(404, 'User not found.');
  }
  return user;
}