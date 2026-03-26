// src/middlewares/error.middleware.ts
import type { Request, Response, NextFunction } from 'express';
import axios, { AxiosError } from 'axios';
import { QueryFailedError } from 'typeorm';

// Customized AppError
export class AppError extends Error {
  statusCode: number;
  reason: string;

  constructor(statusCode: number, message: string, reason = 'business_error') {
    super(message);
    this.statusCode = statusCode;
    this.reason = reason;

    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this);
  }
}

// global error middleware
export function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // reference _next to avoid lint 'defined but never used' complaints
  void _next;
  // Axios network 
  if (axios.isAxiosError(err)) {
    const e = err as AxiosError;
    if (e.code === 'ECONNABORTED') {
      return res.status(504).json({reason: 'TIME_OUT', message: 'Upstream timeout' });
    }
    if (e.response) {
      return res.status(e.response.status).json({
        reason: 'AXIOS_ERROR',
        message: e.message,
      });
    }
    return res.status(504).json({reason: 'AXIOS_NETWORK_ERROR', message: e.message });
  
  }

  // Handle TypeORM query errors (unique constraint / duplicate key)
  if (err instanceof QueryFailedError) {
    const qfe = err as QueryFailedError & { driverError?: unknown };
    const drvRaw = qfe.driverError ?? undefined;
    const drv = typeof drvRaw === 'object' && drvRaw !== null ? (drvRaw as unknown as Record<string, unknown>) : undefined;
    const driverCode = drv && (drv['code'] ?? drv['errno']) ? String(drv['code'] ?? drv['errno']) : null;
    const duplicateCodes = new Set(['ER_DUP_ENTRY', '23505']); // MySQL / Postgres
    const fallbackMsg = qfe.message || 'Database error';
    if (driverCode && duplicateCodes.has(driverCode)) {
      const dbMsg = (drv && (drv['sqlMessage'] ?? drv['message'])) || fallbackMsg || 'Duplicate resource';
      return res.status(409).json({reason: 'CONFLICTS', message: String(dbMsg)});
    }
    const dbMsg = (drv && drv['message']) || fallbackMsg;
    return res.status(400).json({reason: 'DB_ERROR', message: String(dbMsg)});
  }

  // Application errors thrown intentionally
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      reason: err.reason,
      message: err.message,
    });

  }

  // Unexpected errors
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.error('[UNEXPECTED ERROR]', err);
  }
  return res.status(500).json({reason: 'SERVER_ERROR', message: "Internal Server Error"});
}
