/**
 * Health Check Routes
 * System health and status endpoints
 */

import { Router, Request, Response } from 'express';
import os from 'os';
import { systemMonitor } from '../../monitors/system';
import { securityMonitor } from '../../monitors/security';
import config from '../../config';
import { HealthCheckResponse } from '../../types';

const router = Router();

// Package version
const VERSION = process.env['npm_package_version'] ?? '1.0.0';

/**
 * GET /health
 * Basic health check endpoint
 */
router.get('/', (_req: Request, res: Response) => {
  const uptime = process.uptime();
  const monitors = {
    system: systemMonitor.isRunning(),
    security: securityMonitor.isRunning(),
  };

  const isHealthy = monitors.system && monitors.security;
  const status = isHealthy ? 'healthy' : 'degraded';

  const response: HealthCheckResponse = {
    status,
    version: VERSION,
    uptime,
    timestamp: new Date(),
    checks: {
      discord: !!config.discord.webhookUrl,
      monitoring: monitors.system,
      api: true,
    },
  };

  res.status(isHealthy ? 200 : 503).json(response);
});

/**
 * GET /health/detailed
 * Detailed health information
 */
router.get('/detailed', async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: {
        status: 'healthy',
        version: VERSION,
        hostname: os.hostname(),
        uptime: {
          process: process.uptime(),
          system: metrics.uptime,
        },
        monitors: {
          system: {
            running: systemMonitor.isRunning(),
            lastCheck: systemMonitor.getLastCheck(),
          },
          security: {
            running: securityMonitor.isRunning(),
            lastCheck: securityMonitor.getLastCheck(),
          },
        },
        system: {
          platform: metrics.platform,
          release: metrics.release,
          cpu: {
            usage: metrics.cpu.usage,
            cores: metrics.cpu.cores,
          },
          memory: {
            usagePercent: metrics.memory.usagePercent,
            total: metrics.memory.total,
            used: metrics.memory.used,
          },
        },
        config: {
          monitoringInterval: config.monitoring.interval,
          alertsEnabled: {
            system: config.alerts.systemEnabled,
            security: config.alerts.securityEnabled,
            network: config.alerts.networkEnabled,
          },
        },
      },
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve health information',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /health/ready
 * Kubernetes-style readiness probe
 */
router.get('/ready', (_req: Request, res: Response) => {
  const isReady = systemMonitor.isRunning();

  if (isReady) {
    res.status(200).json({
      status: 'ready',
      timestamp: new Date(),
    });
  } else {
    res.status(503).json({
      status: 'not ready',
      message: 'System monitor not running',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /health/live
 * Kubernetes-style liveness probe
 */
router.get('/live', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'alive',
    timestamp: new Date(),
  });
});

export default router;
