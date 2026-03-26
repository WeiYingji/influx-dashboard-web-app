import { type RequestHandler } from 'express';
// middlewares/auth.middleware.ts
// import { Request, Response, NextFunction, } from 'express';
import { verifyToken, type AuthJwtClaims } from '../utils/jwt';
import { AppDataSource } from '../data-source';
import { User } from '../entities/User';
import { AppError } from './error.middleware';

export const authMiddleware: RequestHandler = async (req, res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  if (!token) return next(new AppError(401, 'No token provided', 'NOT_TOKEN_PROVIDED'));

  let claims: AuthJwtClaims & { iat?: number; exp?: number };
  try {
    claims = verifyToken(token);
  } catch {
    return next(new AppError(401, 'Invalid token', 'INVALID_TOKEN'));
  }

  try {
    const userRepo = AppDataSource.getRepository(User);
    const row = await userRepo.findOne({
      where: { id: claims.sub },
      select: ['id', 'tokenVersion'],
    });
    if (!row) return next(new AppError(401, 'Account not found', 'ACCOUNT_NOT_FOUND'));
    if ((claims.JWTversion ?? 0) !== row.tokenVersion) {
      return next(new AppError(401, 'Token revoked', 'TOKEN_REVOKED'));
    }

    // (req as any).user = claims; 
    (req as import('express').Request & {
      user?: import('../utils/jwt').AuthJwtClaims & { iat?: number; exp?: number }
    }).user = claims
    next();
  } catch (e) {

    if (e instanceof AppError) return next(e);
    next(new AppError(500, 'Auth check failed', 'AUTH_CHECK_FAILED'));
  }
};
