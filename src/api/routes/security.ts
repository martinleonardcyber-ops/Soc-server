/**
 * Security Routes
 * Security events and monitoring data
 */

import { Router, Request, Response } from 'express';
import { securityMonitor } from '../../monitors/security';
import { apiKeyAuth } from '../middleware/auth';
import { rateLimitGeneral, rateLimitStrict } from '../middleware/rateLimit';
import { AlertSeverity } from '../../types';

const router = Router();

// Apply rate limiting
router.use(rateLimitGeneral);

/**
 * GET /security/auth
 * Get authentication events
 */
router.get('/auth', apiKeyAuth, (req: Request, res: Response) => {
  const { limit = '100' } = req.query;
  const limitNum = Math.min(parseInt(limit as string, 10) || 100, 1000);

  const events = securityMonitor.getAuthEvents(limitNum);

  res.json({
    success: true,
    data: events,
    count: events.length,
    timestamp: new Date(),
  });
});

/**
 * GET /security/auth/failures
 * Get failed authentication events
 */
router.get('/auth/failures', apiKeyAuth, (req: Request, res: Response) => {
  const { limit = '100' } = req.query;
  const limitNum = Math.min(parseInt(limit as string, 10) || 100, 1000);

  const events = securityMonitor.getAuthEvents(limitNum).filter(e => !e.success);

  res.json({
    success: true,
    data: events,
    count: events.length,
    timestamp: new Date(),
  });
});

/**
 * GET /security/auth/stats
 * Get failed login statistics by source
 */
router.get('/auth/stats', apiKeyAuth, (_req: Request, res: Response) => {
  const stats = securityMonitor.getFailedLoginStats();

  res.json({
    success: true,
    data: stats,
    count: stats.length,
    timestamp: new Date(),
  });
});

/**
 * GET /security/files
 * Get file change events
 */
router.get('/files', apiKeyAuth, (req: Request, res: Response) => {
  const { limit = '100' } = req.query;
  const limitNum = Math.min(parseInt(limit as string, 10) || 100, 1000);

  const events = securityMonitor.getFileEvents(limitNum);

  res.json({
    success: true,
    data: events,
    count: events.length,
    timestamp: new Date(),
  });
});

/**
 * GET /security/suspicious
 * Get suspicious activities
 */
router.get('/suspicious', apiKeyAuth, (req: Request, res: Response) => {
  const { limit = '100' } = req.query;
  const limitNum = Math.min(parseInt(limit as string, 10) || 100, 1000);

  const activities = securityMonitor.getSuspiciousActivities(limitNum);

  res.json({
    success: true,
    data: activities,
    count: activities.length,
    timestamp: new Date(),
  });
});

/**
 * GET /security/status
 * Get security monitor status
 */
router.get('/status', apiKeyAuth, (_req: Request, res: Response) => {
  const authEvents = securityMonitor.getAuthEvents(100);
  const failedLogins = authEvents.filter(e => !e.success);
  const successLogins = authEvents.filter(e => e.success);
  const fileEvents = securityMonitor.getFileEvents(100);
  const suspicious = securityMonitor.getSuspiciousActivities(100);
  const failedStats = securityMonitor.getFailedLoginStats();

  res.json({
    success: true,
    data: {
      monitorRunning: securityMonitor.isRunning(),
      lastCheck: securityMonitor.getLastCheck(),
      summary: {
        totalAuthEvents: authEvents.length,
        failedLogins: failedLogins.length,
        successfulLogins: successLogins.length,
        fileChanges: fileEvents.length,
        suspiciousActivities: suspicious.length,
        blockedSources: failedStats.filter(s => s.count >= 5).length,
      },
      topFailedSources: failedStats.slice(0, 10),
    },
    timestamp: new Date(),
  });
});

/**
 * POST /security/event
 * Log a custom security event
 */
router.post('/event', apiKeyAuth, rateLimitStrict, async (req: Request, res: Response) => {
  const { type, description, severity, metadata } = req.body as {
    type?: string;
    description?: string;
    severity?: string;
    metadata?: Record<string, unknown>;
  };

  if (!type || !description) {
    res.status(400).json({
      success: false,
      error: 'Missing required fields',
      message: 'type and description are required',
      timestamp: new Date(),
    });
    return;
  }

  // Validate severity
  const validSeverity = Object.values(AlertSeverity).includes(severity as AlertSeverity)
    ? (severity as AlertSeverity)
    : AlertSeverity.INFO;

  try {
    await securityMonitor.logSecurityEvent(type, description, validSeverity, metadata);

    res.status(201).json({
      success: true,
      message: 'Security event logged',
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to log security event',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /security/report
 * Get a comprehensive security report
 */
router.get('/report', apiKeyAuth, (_req: Request, res: Response) => {
  const authEvents = securityMonitor.getAuthEvents();
  const fileEvents = securityMonitor.getFileEvents();
  const suspicious = securityMonitor.getSuspiciousActivities();
  const failedStats = securityMonitor.getFailedLoginStats();

  // Calculate time-based statistics
  const now = Date.now();
  const hourAgo = now - 3600000;
  const dayAgo = now - 86400000;

  const authLastHour = authEvents.filter(e => e.timestamp.getTime() > hourAgo);
  const authLastDay = authEvents.filter(e => e.timestamp.getTime() > dayAgo);

  const failedLastHour = authLastHour.filter(e => !e.success);
  const failedLastDay = authLastDay.filter(e => !e.success);

  // Get unique IPs with failed attempts
  const uniqueFailedIPs = new Set(
    authEvents
      .filter(e => !e.success && e.sourceIP)
      .map(e => e.sourceIP)
  );

  // Get unique usernames with failed attempts
  const uniqueFailedUsers = new Set(
    authEvents
      .filter(e => !e.success)
      .map(e => e.username)
  );

  res.json({
    success: true,
    data: {
      generatedAt: new Date(),
      monitorStatus: {
        running: securityMonitor.isRunning(),
        lastCheck: securityMonitor.getLastCheck(),
      },
      authentication: {
        totalEvents: authEvents.length,
        lastHour: {
          total: authLastHour.length,
          failed: failedLastHour.length,
          success: authLastHour.filter(e => e.success).length,
        },
        last24Hours: {
          total: authLastDay.length,
          failed: failedLastDay.length,
          success: authLastDay.filter(e => e.success).length,
        },
        uniqueFailedSources: uniqueFailedIPs.size,
        uniqueFailedUsernames: uniqueFailedUsers.size,
        topAttackers: failedStats.slice(0, 10),
      },
      fileIntegrity: {
        totalChanges: fileEvents.length,
        byType: {
          create: fileEvents.filter(e => e.type === 'create').length,
          modify: fileEvents.filter(e => e.type === 'modify').length,
          delete: fileEvents.filter(e => e.type === 'delete').length,
        },
        recentChanges: fileEvents.slice(0, 10),
      },
      suspiciousActivity: {
        total: suspicious.length,
        bySeverity: {
          info: suspicious.filter(a => a.severity === AlertSeverity.INFO).length,
          warning: suspicious.filter(a => a.severity === AlertSeverity.WARNING).length,
          critical: suspicious.filter(a => a.severity === AlertSeverity.CRITICAL).length,
          emergency: suspicious.filter(a => a.severity === AlertSeverity.EMERGENCY).length,
        },
        recent: suspicious.slice(0, 10),
      },
      recommendations: generateRecommendations(failedStats, suspicious, fileEvents),
    },
    timestamp: new Date(),
  });
});

/**
 * Generate security recommendations based on current data
 */
function generateRecommendations(
  failedStats: { source: string; count: number }[],
  suspicious: { type: string; severity: AlertSeverity }[],
  _fileEvents: { type: string; path: string }[]
): string[] {
  const recommendations: string[] = [];

  // Check for high-risk sources
  const highRiskSources = failedStats.filter(s => s.count >= 10);
  if (highRiskSources.length > 0) {
    recommendations.push(
      `Consider blocking ${highRiskSources.length} IP(s) with excessive failed login attempts`
    );
  }

  // Check for brute force patterns
  const bruteForce = suspicious.filter(a => a.type === 'brute_force_attempt');
  if (bruteForce.length > 0) {
    recommendations.push('Implement fail2ban or similar intrusion prevention');
  }

  // Check for distributed attacks
  const distributed = suspicious.filter(a => a.type === 'distributed_attack');
  if (distributed.length > 0) {
    recommendations.push('Consider implementing geographic IP blocking or CAPTCHA');
  }

  // Check for critical suspicious activities
  const critical = suspicious.filter(
    a => a.severity === AlertSeverity.CRITICAL || a.severity === AlertSeverity.EMERGENCY
  );
  if (critical.length > 0) {
    recommendations.push('Review critical security events immediately');
  }

  if (recommendations.length === 0) {
    recommendations.push('No immediate security concerns detected');
  }

  return recommendations;
}

export default router;
