/**
 * API Server
 * Express server setup with all routes and middleware
 */

import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import config from '../config';
import logger from '../utils/logger';
import {
  healthRoutes,
  alertRoutes,
  metricsRoutes,
  securityRoutes,
  webhookRoutes,
} from './routes';

/**
 * Create and configure Express application
 */
export function createServer(): Application {
  const app = express();

  // Security middleware
  app.use(helmet());

  // CORS configuration
  app.use(
    cors({
      origin: config.server.corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    })
  );

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Request logging
  app.use((req: Request, _res: Response, next: NextFunction) => {
    logger.debug(`${req.method} ${req.path}`, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    next();
  });

  // API Routes
  app.use('/health', healthRoutes);
  app.use('/api/alerts', alertRoutes);
  app.use('/api/metrics', metricsRoutes);
  app.use('/api/security', securityRoutes);
  app.use('/api/webhook', webhookRoutes);

  // Root endpoint
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'SOC Server',
      version: process.env['npm_package_version'] ?? '1.0.0',
      description: 'Security Operations Center Server',
      documentation: '/api-docs',
      health: '/health',
      endpoints: {
        alerts: '/api/alerts',
        metrics: '/api/metrics',
        security: '/api/security',
        webhook: '/api/webhook',
      },
      timestamp: new Date(),
    });
  });

  // API documentation endpoint
  app.get('/api-docs', (_req: Request, res: Response) => {
    res.json({
      openapi: '3.0.0',
      info: {
        title: 'SOC Server API',
        version: '1.0.0',
        description: 'Security Operations Center REST API',
      },
      servers: [
        {
          url: `http://localhost:${config.server.port}`,
          description: 'Local server',
        },
      ],
      paths: {
        '/health': {
          get: {
            summary: 'Health check',
            tags: ['Health'],
            responses: {
              200: { description: 'Server is healthy' },
              503: { description: 'Server is degraded' },
            },
          },
        },
        '/api/alerts': {
          get: {
            summary: 'Get all alerts',
            tags: ['Alerts'],
            security: [{ apiKey: [] }],
            parameters: [
              { name: 'severity', in: 'query', schema: { type: 'string' } },
              { name: 'category', in: 'query', schema: { type: 'string' } },
              { name: 'limit', in: 'query', schema: { type: 'integer' } },
              { name: 'offset', in: 'query', schema: { type: 'integer' } },
            ],
          },
          post: {
            summary: 'Create an alert',
            tags: ['Alerts'],
            security: [{ apiKey: [] }],
          },
        },
        '/api/metrics': {
          get: {
            summary: 'Get current system metrics',
            tags: ['Metrics'],
            security: [{ apiKey: [] }],
          },
        },
        '/api/security/auth': {
          get: {
            summary: 'Get authentication events',
            tags: ['Security'],
            security: [{ apiKey: [] }],
          },
        },
        '/api/webhook/test': {
          post: {
            summary: 'Send test Discord notification',
            tags: ['Webhook'],
            security: [{ apiKey: [] }],
          },
        },
      },
      components: {
        securitySchemes: {
          apiKey: {
            type: 'apiKey',
            in: 'header',
            name: 'X-API-Key',
          },
        },
      },
    });
  });

  // 404 handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: 'Not Found',
      message: 'The requested endpoint does not exist',
      timestamp: new Date(),
    });
  });

  // Error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    logger.error('Unhandled error', { error: err.message, stack: err.stack });

    res.status(500).json({
      success: false,
      error: 'Internal Server Error',
      message: config.nodeEnv === 'development' ? err.message : 'An unexpected error occurred',
      timestamp: new Date(),
    });
  });

  return app;
}

/**
 * Start the API server
 */
export async function startServer(): Promise<void> {
  const app = createServer();

  return new Promise((resolve, reject) => {
    const server = app.listen(config.server.port, config.server.host, () => {
      logger.info(
        `API server listening on http://${config.server.host}:${config.server.port}`
      );
      resolve();
    });

    server.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(`Port ${config.server.port} is already in use`);
      }
      reject(error);
    });
  });
}

export default { createServer, startServer };
