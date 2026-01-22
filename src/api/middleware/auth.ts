/**
 * Authentication Middleware
 * API key validation for protected routes
 */

import { Request, Response, NextFunction } from 'express';
import config from '../../config';
import logger from '../../utils/logger';

export interface AuthenticatedRequest extends Request {
  authenticated: boolean;
}

/**
 * API Key authentication middleware
 */
export function apiKeyAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Skip auth if no API key is configured
  if (!config.server.apiKey) {
    (req as AuthenticatedRequest).authenticated = true;
    next();
    return;
  }

  // Check for API key in headers
  const apiKey = req.headers['x-api-key'] ?? req.headers['authorization']?.replace('Bearer ', '');

  if (!apiKey) {
    logger.warn('API request without authentication', {
      ip: req.ip,
      path: req.path,
      method: req.method,
    });
    res.status(401).json({
      success: false,
      error: 'Authentication required',
      message: 'Please provide an API key via X-API-Key header or Authorization: Bearer <key>',
      timestamp: new Date(),
    });
    return;
  }

  if (apiKey !== config.server.apiKey) {
    logger.warn('API request with invalid key', {
      ip: req.ip,
      path: req.path,
      method: req.method,
    });
    res.status(403).json({
      success: false,
      error: 'Invalid API key',
      message: 'The provided API key is not valid',
      timestamp: new Date(),
    });
    return;
  }

  (req as AuthenticatedRequest).authenticated = true;
  next();
}

/**
 * Optional authentication - sets authenticated flag but doesn't block
 */
export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const apiKey = req.headers['x-api-key'] ?? req.headers['authorization']?.replace('Bearer ', '');
  (req as AuthenticatedRequest).authenticated = apiKey === config.server.apiKey;
  next();
}

export default apiKeyAuth;
