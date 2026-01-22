/**
 * Rate Limiting Middleware
 * Protect API endpoints from abuse
 */

import { Request, Response, NextFunction } from 'express';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import logger from '../../utils/logger';

// Rate limiter instances
const generalLimiter = new RateLimiterMemory({
  points: 100, // Number of requests
  duration: 60, // Per 60 seconds
});

const strictLimiter = new RateLimiterMemory({
  points: 10, // Number of requests
  duration: 60, // Per 60 seconds
});

const webhookLimiter = new RateLimiterMemory({
  points: 30, // Number of requests
  duration: 60, // Per 60 seconds
});

/**
 * Get client IP from request
 */
function getClientIP(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
    return forwardedIp?.trim() ?? req.ip ?? 'unknown';
  }
  return req.ip ?? 'unknown';
}

/**
 * General rate limiting middleware
 */
export async function rateLimitGeneral(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const ip = getClientIP(req);
    await generalLimiter.consume(ip);
    next();
  } catch {
    logger.warn('Rate limit exceeded', {
      ip: getClientIP(req),
      path: req.path,
    });
    res.status(429).json({
      success: false,
      error: 'Too many requests',
      message: 'Please slow down and try again later',
      timestamp: new Date(),
    });
  }
}

/**
 * Strict rate limiting for sensitive endpoints
 */
export async function rateLimitStrict(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const ip = getClientIP(req);
    await strictLimiter.consume(ip);
    next();
  } catch {
    logger.warn('Strict rate limit exceeded', {
      ip: getClientIP(req),
      path: req.path,
    });
    res.status(429).json({
      success: false,
      error: 'Too many requests',
      message: 'This endpoint has strict rate limiting. Please try again later.',
      timestamp: new Date(),
    });
  }
}

/**
 * Rate limiting for webhook test endpoints
 */
export async function rateLimitWebhook(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const ip = getClientIP(req);
    await webhookLimiter.consume(ip);
    next();
  } catch {
    logger.warn('Webhook rate limit exceeded', {
      ip: getClientIP(req),
      path: req.path,
    });
    res.status(429).json({
      success: false,
      error: 'Too many requests',
      message: 'Webhook requests are rate limited. Please wait before testing again.',
      timestamp: new Date(),
    });
  }
}

export default rateLimitGeneral;
