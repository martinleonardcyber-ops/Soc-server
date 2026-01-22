/**
 * Discord Webhook Service
 * Sends formatted alerts and notifications to Discord
 */

import axios, { AxiosError } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';
import logger from '../utils/logger';
import type {
  Alert,
  AlertSeverity,
  AlertCategory,
  DiscordWebhookPayload,
  DiscordEmbed,
  DiscordEmbedField,
  SystemMetrics,
  AuthEvent,
  FileChangeEvent,
  SuspiciousActivity,
} from '../types';
import { AlertSeverity as Severity } from '../types';

// Rate limiting
const alertHistory: Map<string, number[]> = new Map();
const cooldownTracker: Map<string, number> = new Map();

// Severity colors for Discord embeds
const SEVERITY_COLORS: Record<AlertSeverity, number> = {
  info: 0x3498db, // Blue
  warning: 0xf39c12, // Orange
  critical: 0xe74c3c, // Red
  emergency: 0x9b59b6, // Purple
};

// Severity emojis
const SEVERITY_EMOJIS: Record<AlertSeverity, string> = {
  info: 'ℹ️',
  warning: '⚠️',
  critical: '🚨',
  emergency: '🔥',
};

// Category emojis
const CATEGORY_EMOJIS: Record<AlertCategory, string> = {
  system: '🖥️',
  security: '🔒',
  network: '🌐',
  application: '📱',
  custom: '📋',
};

/**
 * Check if alert is rate limited
 */
function isRateLimited(alertKey: string): boolean {
  const now = Date.now();
  const hourAgo = now - 3600000;

  // Check cooldown
  const lastSent = cooldownTracker.get(alertKey);
  if (lastSent && now - lastSent < config.alerts.cooldown * 1000) {
    return true;
  }

  // Check hourly limit
  const history = alertHistory.get(alertKey) ?? [];
  const recentAlerts = history.filter(time => time > hourAgo);

  if (recentAlerts.length >= config.alerts.maxPerHour) {
    return true;
  }

  return false;
}

/**
 * Record alert sent for rate limiting
 */
function recordAlert(alertKey: string): void {
  const now = Date.now();
  cooldownTracker.set(alertKey, now);

  const history = alertHistory.get(alertKey) ?? [];
  history.push(now);

  // Clean old entries
  const hourAgo = now - 3600000;
  const recentHistory = history.filter(time => time > hourAgo);
  alertHistory.set(alertKey, recentHistory);
}

/**
 * Get the appropriate webhook URL based on severity
 */
function getWebhookUrl(severity: AlertSeverity): string {
  switch (severity) {
    case Severity.CRITICAL:
    case Severity.EMERGENCY:
      return config.discord.webhookCritical ?? config.discord.webhookUrl;
    case Severity.WARNING:
      return config.discord.webhookWarning ?? config.discord.webhookUrl;
    case Severity.INFO:
      return config.discord.webhookInfo ?? config.discord.webhookUrl;
    default:
      return config.discord.webhookUrl;
  }
}

/**
 * Build mention string for alerts
 */
function buildMentions(severity: AlertSeverity): string {
  const mentions: string[] = [];

  // Only mention for critical/emergency
  if (severity === Severity.CRITICAL || severity === Severity.EMERGENCY) {
    if (config.discord.mentionRoleId) {
      mentions.push(`<@&${config.discord.mentionRoleId}>`);
    }
    if (config.discord.mentionUserId) {
      mentions.push(`<@${config.discord.mentionUserId}>`);
    }
  }

  return mentions.join(' ');
}

/**
 * Format bytes to human readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) {
    return '0 B';
  }
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Format uptime to human readable string
 */
function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  const parts: string[] = [];
  if (days > 0) {
    parts.push(`${days}d`);
  }
  if (hours > 0) {
    parts.push(`${hours}h`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}m`);
  }

  return parts.length > 0 ? parts.join(' ') : '< 1m';
}

/**
 * Create a progress bar string
 */
function createProgressBar(percentage: number, length: number = 10): string {
  const filled = Math.round((percentage / 100) * length);
  const empty = length - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  return `\`${bar}\` ${percentage.toFixed(1)}%`;
}

/**
 * Send a webhook payload to Discord
 */
async function sendWebhook(url: string, payload: DiscordWebhookPayload): Promise<boolean> {
  try {
    await axios.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    });
    logger.debug('Discord webhook sent successfully');
    return true;
  } catch (error) {
    const axiosError = error as AxiosError;
    if (axiosError.response) {
      logger.error(`Discord webhook failed: ${axiosError.response.status}`, {
        status: axiosError.response.status,
        data: axiosError.response.data,
      });
    } else {
      logger.error(`Discord webhook failed: ${axiosError.message}`);
    }
    return false;
  }
}

/**
 * Discord Webhook Service Class
 */
export class DiscordService {
  private static instance: DiscordService;

  private constructor() {}

  public static getInstance(): DiscordService {
    if (!DiscordService.instance) {
      DiscordService.instance = new DiscordService();
    }
    return DiscordService.instance;
  }

  /**
   * Send a generic alert to Discord
   */
  async sendAlert(alert: Alert): Promise<boolean> {
    const alertKey = `${alert.category}:${alert.title}`;

    if (isRateLimited(alertKey)) {
      logger.debug(`Alert rate limited: ${alertKey}`);
      return false;
    }

    const mentions = buildMentions(alert.severity);
    const webhookUrl = getWebhookUrl(alert.severity);

    const embed: DiscordEmbed = {
      title: `${SEVERITY_EMOJIS[alert.severity]} ${CATEGORY_EMOJIS[alert.category]} ${alert.title}`,
      description: alert.description,
      color: SEVERITY_COLORS[alert.severity],
      timestamp: alert.timestamp.toISOString(),
      footer: {
        text: `SOC Server | Alert ID: ${alert.id}`,
      },
      fields: [
        {
          name: '📊 Severity',
          value: alert.severity.toUpperCase(),
          inline: true,
        },
        {
          name: '📁 Category',
          value: alert.category.charAt(0).toUpperCase() + alert.category.slice(1),
          inline: true,
        },
        {
          name: '🖥️ Hostname',
          value: alert.hostname,
          inline: true,
        },
        {
          name: '📍 Source',
          value: alert.source,
          inline: true,
        },
      ],
    };

    // Add metadata fields if present
    if (alert.metadata && Object.keys(alert.metadata).length > 0) {
      const metadataFields: DiscordEmbedField[] = Object.entries(alert.metadata)
        .slice(0, 5) // Limit to 5 fields
        .map(([key, value]) => ({
          name: key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '),
          value: String(value).substring(0, 1024),
          inline: true,
        }));
      embed.fields = [...(embed.fields ?? []), ...metadataFields];
    }

    const payload: DiscordWebhookPayload = {
      content: mentions || undefined,
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    const success = await sendWebhook(webhookUrl, payload);

    if (success) {
      recordAlert(alertKey);
      logger.alert(`Alert sent to Discord: ${alert.title}`, { alertId: alert.id });
    }

    return success;
  }

  /**
   * Send system metrics report to Discord
   */
  async sendMetricsReport(metrics: SystemMetrics): Promise<boolean> {
    const cpuColor =
      metrics.cpu.usage > config.monitoring.cpu.criticalThreshold
        ? SEVERITY_COLORS.critical
        : metrics.cpu.usage > config.monitoring.cpu.warningThreshold
          ? SEVERITY_COLORS.warning
          : SEVERITY_COLORS.info;

    const fields: DiscordEmbedField[] = [
      {
        name: '🖥️ CPU Usage',
        value: createProgressBar(metrics.cpu.usage),
        inline: true,
      },
      {
        name: '💾 Memory Usage',
        value: createProgressBar(metrics.memory.usagePercent),
        inline: true,
      },
      {
        name: '⏱️ Uptime',
        value: formatUptime(metrics.uptime),
        inline: true,
      },
      {
        name: '📊 Load Average',
        value: metrics.cpu.loadAverage.map(l => l.toFixed(2)).join(' | '),
        inline: true,
      },
      {
        name: '🔄 Processes',
        value: `${metrics.processes.running} running / ${metrics.processes.total} total`,
        inline: true,
      },
      {
        name: '💻 Platform',
        value: `${metrics.platform} ${metrics.release}`,
        inline: true,
      },
    ];

    // Add disk usage for each mount point
    metrics.disks.slice(0, 3).forEach(disk => {
      fields.push({
        name: `💿 Disk (${disk.mountpoint})`,
        value: `${createProgressBar(disk.usagePercent)}\n${formatBytes(disk.available)} free`,
        inline: true,
      });
    });

    // Add memory details
    fields.push({
      name: '📈 Memory Details',
      value: `Used: ${formatBytes(metrics.memory.used)} / ${formatBytes(metrics.memory.total)}`,
      inline: false,
    });

    const embed: DiscordEmbed = {
      title: '📊 System Metrics Report',
      description: `System health snapshot for **${metrics.hostname}**`,
      color: cpuColor,
      timestamp: metrics.timestamp.toISOString(),
      footer: {
        text: 'SOC Server | Metrics Report',
      },
      fields,
    };

    const payload: DiscordWebhookPayload = {
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    return sendWebhook(config.discord.webhookUrl, payload);
  }

  /**
   * Send authentication event alert
   */
  async sendAuthAlert(event: AuthEvent, hostname: string): Promise<boolean> {
    const severity = event.success ? Severity.INFO : Severity.WARNING;
    const alertKey = `auth:${event.type}:${event.username}`;

    if (isRateLimited(alertKey)) {
      return false;
    }

    const embed: DiscordEmbed = {
      title: `${event.success ? '✅' : '❌'} Authentication Event`,
      description: event.success
        ? `Successful ${event.type} for user **${event.username}**`
        : `Failed ${event.type} attempt for user **${event.username}**`,
      color: event.success ? 0x2ecc71 : SEVERITY_COLORS.warning,
      timestamp: event.timestamp.toISOString(),
      footer: {
        text: 'SOC Server | Auth Monitor',
      },
      fields: [
        {
          name: '👤 Username',
          value: event.username,
          inline: true,
        },
        {
          name: '🔑 Type',
          value: event.type.toUpperCase(),
          inline: true,
        },
        {
          name: '🖥️ Hostname',
          value: hostname,
          inline: true,
        },
      ],
    };

    if (event.sourceIP) {
      embed.fields?.push({
        name: '🌐 Source IP',
        value: event.sourceIP,
        inline: true,
      });
    }

    if (event.method) {
      embed.fields?.push({
        name: '🔐 Method',
        value: event.method,
        inline: true,
      });
    }

    if (event.details) {
      embed.fields?.push({
        name: '📝 Details',
        value: event.details.substring(0, 1024),
        inline: false,
      });
    }

    const payload: DiscordWebhookPayload = {
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    const webhookUrl = getWebhookUrl(severity);
    const success = await sendWebhook(webhookUrl, payload);

    if (success) {
      recordAlert(alertKey);
    }

    return success;
  }

  /**
   * Send file change alert
   */
  async sendFileChangeAlert(event: FileChangeEvent, hostname: string): Promise<boolean> {
    const alertKey = `file:${event.type}:${event.path}`;

    if (isRateLimited(alertKey)) {
      return false;
    }

    const typeEmojis: Record<string, string> = {
      create: '📄',
      modify: '✏️',
      delete: '🗑️',
      rename: '📝',
      chmod: '🔐',
      chown: '👤',
    };

    const embed: DiscordEmbed = {
      title: `${typeEmojis[event.type] ?? '📁'} File ${event.type.charAt(0).toUpperCase() + event.type.slice(1)} Detected`,
      description: `A critical file has been ${event.type}d`,
      color: SEVERITY_COLORS.warning,
      timestamp: event.timestamp.toISOString(),
      footer: {
        text: 'SOC Server | File Monitor',
      },
      fields: [
        {
          name: '📁 File Path',
          value: `\`${event.path}\``,
          inline: false,
        },
        {
          name: '🔄 Action',
          value: event.type.toUpperCase(),
          inline: true,
        },
        {
          name: '🖥️ Hostname',
          value: hostname,
          inline: true,
        },
      ],
    };

    if (event.oldPath) {
      embed.fields?.push({
        name: '📂 Previous Path',
        value: `\`${event.oldPath}\``,
        inline: false,
      });
    }

    if (event.user) {
      embed.fields?.push({
        name: '👤 User',
        value: event.user,
        inline: true,
      });
    }

    if (event.permissions) {
      embed.fields?.push({
        name: '🔐 Permissions',
        value: event.permissions,
        inline: true,
      });
    }

    if (event.size !== undefined) {
      embed.fields?.push({
        name: '📊 Size',
        value: formatBytes(event.size),
        inline: true,
      });
    }

    const payload: DiscordWebhookPayload = {
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    const success = await sendWebhook(getWebhookUrl(Severity.WARNING), payload);

    if (success) {
      recordAlert(alertKey);
    }

    return success;
  }

  /**
   * Send suspicious activity alert
   */
  async sendSuspiciousActivityAlert(
    activity: SuspiciousActivity,
    hostname: string
  ): Promise<boolean> {
    const alertKey = `suspicious:${activity.type}:${activity.source}`;

    if (isRateLimited(alertKey)) {
      return false;
    }

    const mentions = buildMentions(activity.severity);

    const embed: DiscordEmbed = {
      title: `${SEVERITY_EMOJIS[activity.severity]} Suspicious Activity Detected`,
      description: activity.description,
      color: SEVERITY_COLORS[activity.severity],
      timestamp: activity.timestamp.toISOString(),
      footer: {
        text: 'SOC Server | Security Monitor',
      },
      fields: [
        {
          name: '🔍 Type',
          value: activity.type,
          inline: true,
        },
        {
          name: '📊 Severity',
          value: activity.severity.toUpperCase(),
          inline: true,
        },
        {
          name: '📍 Source',
          value: activity.source,
          inline: true,
        },
        {
          name: '🖥️ Hostname',
          value: hostname,
          inline: true,
        },
      ],
    };

    // Add evidence fields
    if (activity.evidence && Object.keys(activity.evidence).length > 0) {
      const evidenceStr = Object.entries(activity.evidence)
        .map(([k, v]) => `**${k}:** ${String(v)}`)
        .join('\n');
      embed.fields?.push({
        name: '📋 Evidence',
        value: evidenceStr.substring(0, 1024),
        inline: false,
      });
    }

    if (activity.recommendation) {
      embed.fields?.push({
        name: '💡 Recommendation',
        value: activity.recommendation,
        inline: false,
      });
    }

    const payload: DiscordWebhookPayload = {
      content: mentions || undefined,
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    const success = await sendWebhook(getWebhookUrl(activity.severity), payload);

    if (success) {
      recordAlert(alertKey);
    }

    return success;
  }

  /**
   * Send a startup notification
   */
  async sendStartupNotification(hostname: string, version: string): Promise<boolean> {
    const embed: DiscordEmbed = {
      title: '🚀 SOC Server Started',
      description: 'Security Operations Center is now online and monitoring.',
      color: 0x2ecc71,
      timestamp: new Date().toISOString(),
      footer: {
        text: `SOC Server v${version}`,
      },
      fields: [
        {
          name: '🖥️ Hostname',
          value: hostname,
          inline: true,
        },
        {
          name: '📡 Status',
          value: 'Online',
          inline: true,
        },
        {
          name: '⏰ Started At',
          value: new Date().toLocaleString(),
          inline: true,
        },
      ],
    };

    const payload: DiscordWebhookPayload = {
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    return sendWebhook(config.discord.webhookUrl, payload);
  }

  /**
   * Send a shutdown notification
   */
  async sendShutdownNotification(hostname: string, reason: string = 'Manual shutdown'): Promise<boolean> {
    const embed: DiscordEmbed = {
      title: '🛑 SOC Server Shutting Down',
      description: 'Security Operations Center is going offline.',
      color: 0xe74c3c,
      timestamp: new Date().toISOString(),
      footer: {
        text: 'SOC Server',
      },
      fields: [
        {
          name: '🖥️ Hostname',
          value: hostname,
          inline: true,
        },
        {
          name: '📝 Reason',
          value: reason,
          inline: true,
        },
      ],
    };

    const payload: DiscordWebhookPayload = {
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    return sendWebhook(config.discord.webhookUrl, payload);
  }

  /**
   * Send a test notification
   */
  async sendTestNotification(): Promise<boolean> {
    const embed: DiscordEmbed = {
      title: '🧪 Test Notification',
      description: 'This is a test notification from SOC Server. If you see this, Discord webhooks are working correctly!',
      color: 0x9b59b6,
      timestamp: new Date().toISOString(),
      footer: {
        text: 'SOC Server | Test',
      },
      fields: [
        {
          name: '✅ Status',
          value: 'Webhook is working!',
          inline: true,
        },
        {
          name: '⏰ Time',
          value: new Date().toLocaleString(),
          inline: true,
        },
      ],
    };

    const payload: DiscordWebhookPayload = {
      username: config.discord.username,
      avatar_url: config.discord.avatarUrl,
      embeds: [embed],
    };

    return sendWebhook(config.discord.webhookUrl, payload);
  }
}

// Export singleton instance
export const discordService = DiscordService.getInstance();
export default discordService;
