/**
 * Alert Routes
 * CRUD operations for alerts
 */

import { Router, Request, Response } from 'express';
import { alertManager } from '../../services/alertManager';
import { apiKeyAuth } from '../middleware/auth';
import { rateLimitGeneral } from '../middleware/rateLimit';
import { AlertSeverity, AlertCategory, AlertStatus } from '../../types';

const router = Router();

// Apply rate limiting to all routes
router.use(rateLimitGeneral);

/**
 * GET /alerts
 * Get all alerts with optional filtering
 */
router.get('/', apiKeyAuth, (req: Request, res: Response) => {
  const {
    severity,
    category,
    status,
    limit = '100',
    offset = '0',
    acknowledged,
  } = req.query;

  let alerts = alertManager.getAllAlerts();

  // Filter by severity
  if (severity && Object.values(AlertSeverity).includes(severity as AlertSeverity)) {
    alerts = alerts.filter(a => a.severity === severity);
  }

  // Filter by category
  if (category && Object.values(AlertCategory).includes(category as AlertCategory)) {
    alerts = alerts.filter(a => a.category === category);
  }

  // Filter by status
  if (status && Object.values(AlertStatus).includes(status as AlertStatus)) {
    alerts = alerts.filter(a => a.status === status);
  }

  // Filter by acknowledged
  if (acknowledged !== undefined) {
    const isAcknowledged = acknowledged === 'true';
    alerts = alerts.filter(a => a.acknowledged === isAcknowledged);
  }

  // Pagination
  const total = alerts.length;
  const limitNum = Math.min(parseInt(limit as string, 10) || 100, 1000);
  const offsetNum = parseInt(offset as string, 10) || 0;
  const paginatedAlerts = alerts.slice(offsetNum, offsetNum + limitNum);

  res.json({
    success: true,
    data: paginatedAlerts,
    total,
    limit: limitNum,
    offset: offsetNum,
    timestamp: new Date(),
  });
});

/**
 * GET /alerts/stats
 * Get alert statistics
 */
router.get('/stats', apiKeyAuth, (_req: Request, res: Response) => {
  const stats = alertManager.getStatistics();

  res.json({
    success: true,
    data: stats,
    timestamp: new Date(),
  });
});

/**
 * GET /alerts/recent
 * Get recent alerts
 */
router.get('/recent', apiKeyAuth, (req: Request, res: Response) => {
  const { minutes = '60' } = req.query;
  const minutesNum = parseInt(minutes as string, 10) || 60;

  const alerts = alertManager.getRecentAlerts(minutesNum);

  res.json({
    success: true,
    data: alerts,
    count: alerts.length,
    period: `${minutesNum} minutes`,
    timestamp: new Date(),
  });
});

/**
 * GET /alerts/unacknowledged
 * Get unacknowledged alerts
 */
router.get('/unacknowledged', apiKeyAuth, (_req: Request, res: Response) => {
  const alerts = alertManager.getUnacknowledgedAlerts();

  res.json({
    success: true,
    data: alerts,
    count: alerts.length,
    timestamp: new Date(),
  });
});

/**
 * GET /alerts/:id
 * Get single alert by ID
 */
router.get('/:id', apiKeyAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const alert = alertManager.getAlert(id ?? '');

  if (!alert) {
    res.status(404).json({
      success: false,
      error: 'Alert not found',
      timestamp: new Date(),
    });
    return;
  }

  res.json({
    success: true,
    data: alert,
    timestamp: new Date(),
  });
});

/**
 * POST /alerts
 * Create a new alert manually
 */
router.post('/', apiKeyAuth, async (req: Request, res: Response) => {
  const { severity, category, title, description, metadata } = req.body as {
    severity?: string;
    category?: string;
    title?: string;
    description?: string;
    metadata?: Record<string, unknown>;
  };

  // Validate required fields
  if (!title || !description) {
    res.status(400).json({
      success: false,
      error: 'Missing required fields',
      message: 'title and description are required',
      timestamp: new Date(),
    });
    return;
  }

  // Validate severity
  const validSeverity = Object.values(AlertSeverity).includes(severity as AlertSeverity)
    ? (severity as AlertSeverity)
    : AlertSeverity.INFO;

  // Validate category
  const validCategory = Object.values(AlertCategory).includes(category as AlertCategory)
    ? (category as AlertCategory)
    : AlertCategory.CUSTOM;

  try {
    const alert = await alertManager.createAlert({
      severity: validSeverity,
      category: validCategory,
      title,
      description,
      source: 'api',
      metadata,
    });

    res.status(201).json({
      success: true,
      data: alert,
      message: 'Alert created successfully',
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to create alert',
      timestamp: new Date(),
    });
  }
});

/**
 * PATCH /alerts/:id/acknowledge
 * Acknowledge an alert
 */
router.patch('/:id/acknowledge', apiKeyAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const { acknowledgedBy } = req.body as { acknowledgedBy?: string };

  const alert = alertManager.acknowledgeAlert(id ?? '', acknowledgedBy ?? 'api');

  if (!alert) {
    res.status(404).json({
      success: false,
      error: 'Alert not found',
      timestamp: new Date(),
    });
    return;
  }

  res.json({
    success: true,
    data: alert,
    message: 'Alert acknowledged',
    timestamp: new Date(),
  });
});

/**
 * PATCH /alerts/:id/status
 * Update alert status
 */
router.patch('/:id/status', apiKeyAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body as { status?: string };

  if (!status || !Object.values(AlertStatus).includes(status as AlertStatus)) {
    res.status(400).json({
      success: false,
      error: 'Invalid status',
      message: `Status must be one of: ${Object.values(AlertStatus).join(', ')}`,
      timestamp: new Date(),
    });
    return;
  }

  const alert = alertManager.updateAlertStatus(id ?? '', status as AlertStatus);

  if (!alert) {
    res.status(404).json({
      success: false,
      error: 'Alert not found',
      timestamp: new Date(),
    });
    return;
  }

  res.json({
    success: true,
    data: alert,
    message: `Alert status updated to ${status}`,
    timestamp: new Date(),
  });
});

/**
 * DELETE /alerts/:id
 * Delete an alert
 */
router.delete('/:id', apiKeyAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const deleted = alertManager.deleteAlert(id ?? '');

  if (!deleted) {
    res.status(404).json({
      success: false,
      error: 'Alert not found',
      timestamp: new Date(),
    });
    return;
  }

  res.json({
    success: true,
    message: 'Alert deleted',
    timestamp: new Date(),
  });
});

/**
 * POST /alerts/cleanup
 * Clean up old alerts
 */
router.post('/cleanup', apiKeyAuth, (req: Request, res: Response) => {
  const { days = 7 } = req.body as { days?: number };
  const daysNum = Math.max(1, Math.min(days, 365));

  const count = alertManager.clearOldAlerts(daysNum);

  res.json({
    success: true,
    message: `Cleaned up ${count} alerts older than ${daysNum} days`,
    deletedCount: count,
    timestamp: new Date(),
  });
});

export default router;
