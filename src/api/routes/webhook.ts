/**
 * Webhook Routes
 * Discord webhook testing and manual notifications
 */

import { Router, Request, Response } from 'express';
import { discordService } from '../../services/discord';
import { systemMonitor } from '../../monitors/system';
import { apiKeyAuth } from '../middleware/auth';
import { rateLimitWebhook } from '../middleware/rateLimit';

const router = Router();

// Apply rate limiting for webhook routes
router.use(rateLimitWebhook);
router.use(apiKeyAuth);

/**
 * POST /webhook/test
 * Send a test notification to Discord
 */
router.post('/test', async (_req: Request, res: Response) => {
  try {
    const success = await discordService.sendTestNotification();

    if (success) {
      res.json({
        success: true,
        message: 'Test notification sent to Discord',
        timestamp: new Date(),
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Failed to send test notification',
        message: 'Check your Discord webhook URL configuration',
        timestamp: new Date(),
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to send test notification',
      timestamp: new Date(),
    });
  }
});

/**
 * POST /webhook/metrics
 * Send current system metrics to Discord
 */
router.post('/metrics', async (_req: Request, res: Response) => {
  try {
    const success = await systemMonitor.sendMetricsReport();

    if (success) {
      res.json({
        success: true,
        message: 'Metrics report sent to Discord',
        timestamp: new Date(),
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Failed to send metrics report',
        timestamp: new Date(),
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to send metrics report',
      timestamp: new Date(),
    });
  }
});

/**
 * POST /webhook/custom
 * Send a custom message to Discord
 */
router.post('/custom', async (req: Request, res: Response) => {
  const { title, description, color, fields } = req.body as {
    title?: string;
    description?: string;
    color?: number;
    fields?: Array<{ name: string; value: string; inline?: boolean }>;
  };

  if (!title || !description) {
    res.status(400).json({
      success: false,
      error: 'Missing required fields',
      message: 'title and description are required',
      timestamp: new Date(),
    });
    return;
  }

  try {
    // Use the Discord service's internal sendWebhook method
    const axios = await import('axios');
    const config = await import('../../config');

    const payload = {
      username: config.default.discord.username,
      avatar_url: config.default.discord.avatarUrl,
      embeds: [
        {
          title,
          description,
          color: color ?? 0x3498db,
          timestamp: new Date().toISOString(),
          footer: {
            text: 'SOC Server | Custom Message',
          },
          fields: fields ?? [],
        },
      ],
    };

    await axios.default.post(config.default.discord.webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
    });

    res.json({
      success: true,
      message: 'Custom message sent to Discord',
      timestamp: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to send custom message',
      timestamp: new Date(),
    });
  }
});

/**
 * GET /webhook/status
 * Check Discord webhook configuration status
 */
router.get('/status', async (_req: Request, res: Response) => {
  const config = await import('../../config');

  const webhookConfigured = !!config.default.discord.webhookUrl;
  const webhookUrl = config.default.discord.webhookUrl
    ? config.default.discord.webhookUrl.replace(/\/[^/]+\/[^/]+$/, '/****/****')
    : null;

  res.json({
    success: true,
    data: {
      configured: webhookConfigured,
      webhookUrl,
      username: config.default.discord.username,
      hasAvatar: !!config.default.discord.avatarUrl,
      separateWebhooks: {
        critical: !!config.default.discord.webhookCritical,
        warning: !!config.default.discord.webhookWarning,
        info: !!config.default.discord.webhookInfo,
      },
      mentions: {
        roleId: config.default.discord.mentionRoleId ? '****' : null,
        userId: config.default.discord.mentionUserId ? '****' : null,
      },
    },
    timestamp: new Date(),
  });
});

export default router;
