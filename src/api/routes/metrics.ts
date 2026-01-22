/**
 * Metrics Routes
 * System metrics and monitoring data
 */

import { Router, Request, Response } from 'express';
import { systemMonitor } from '../../monitors/system';
import { apiKeyAuth } from '../middleware/auth';
import { rateLimitGeneral } from '../middleware/rateLimit';

const router = Router();

// Apply rate limiting
router.use(rateLimitGeneral);

/**
 * GET /metrics
 * Get current system metrics
 */
router.get('/', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: metrics,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect metrics',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /metrics/history
 * Get metrics history
 */
router.get('/history', apiKeyAuth, (req: Request, res: Response) => {
  const { limit = '60' } = req.query;
  const limitNum = Math.min(parseInt(limit as string, 10) || 60, 1000);

  const history = systemMonitor.getHistory();
  const limitedHistory = history.slice(-limitNum);

  res.json({
    success: true,
    data: limitedHistory,
    count: limitedHistory.length,
    timestamp: new Date(),
  });
});

/**
 * GET /metrics/cpu
 * Get CPU metrics only
 */
router.get('/cpu', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: {
        ...metrics.cpu,
        timestamp: metrics.timestamp,
      },
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect CPU metrics',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /metrics/memory
 * Get memory metrics only
 */
router.get('/memory', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: {
        ...metrics.memory,
        timestamp: metrics.timestamp,
      },
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect memory metrics',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /metrics/disk
 * Get disk metrics
 */
router.get('/disk', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: metrics.disks,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect disk metrics',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /metrics/network
 * Get network metrics
 */
router.get('/network', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: metrics.network,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect network metrics',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /metrics/processes
 * Get process metrics
 */
router.get('/processes', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: metrics.processes,
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect process metrics',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /metrics/summary
 * Get a summary of key metrics
 */
router.get('/summary', apiKeyAuth, async (_req: Request, res: Response) => {
  try {
    const metrics = await systemMonitor.getCurrentMetrics();

    res.json({
      success: true,
      data: {
        hostname: metrics.hostname,
        uptime: metrics.uptime,
        cpu: {
          usage: metrics.cpu.usage,
          cores: metrics.cpu.cores,
          loadAverage: metrics.cpu.loadAverage,
        },
        memory: {
          usagePercent: metrics.memory.usagePercent,
          totalGB: (metrics.memory.total / 1024 / 1024 / 1024).toFixed(2),
          usedGB: (metrics.memory.used / 1024 / 1024 / 1024).toFixed(2),
        },
        disks: metrics.disks.map(d => ({
          mount: d.mountpoint,
          usagePercent: d.usagePercent,
          availableGB: (d.available / 1024 / 1024 / 1024).toFixed(2),
        })),
        processes: metrics.processes,
      },
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect metrics summary',
      timestamp: new Date(),
    });
  }
});

export default router;
