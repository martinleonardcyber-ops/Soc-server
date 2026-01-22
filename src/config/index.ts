/**
 * SOC Server Configuration
 * Loads and validates environment variables
 */

import dotenv from 'dotenv';
import path from 'path';
import type { Config } from '../types';

// Load environment variables from .env file
dotenv.config();

/**
 * Parse a comma-separated string into an array
 */
function parseArrayEnv(value: string | undefined, defaultValue: string[] = []): string[] {
  if (!value || value.trim() === '') {
    return defaultValue;
  }
  return value.split(',').map(item => item.trim()).filter(Boolean);
}

/**
 * Parse an integer from environment variable with default
 */
function parseIntEnv(value: string | undefined, defaultValue: number): number {
  if (!value) {
    return defaultValue;
  }
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Parse a boolean from environment variable
 */
function parseBoolEnv(value: string | undefined, defaultValue: boolean): boolean {
  if (!value) {
    return defaultValue;
  }
  return value.toLowerCase() === 'true' || value === '1';
}

/**
 * Validate required configuration
 */
function validateConfig(config: Config): void {
  const errors: string[] = [];

  if (!config.discord.webhookUrl) {
    errors.push('DISCORD_WEBHOOK_URL is required');
  } else if (!config.discord.webhookUrl.startsWith('https://discord.com/api/webhooks/')) {
    errors.push('DISCORD_WEBHOOK_URL must be a valid Discord webhook URL');
  }

  if (config.server.port < 1 || config.server.port > 65535) {
    errors.push('API_PORT must be between 1 and 65535');
  }

  if (config.monitoring.interval < 5000) {
    errors.push('MONITOR_INTERVAL must be at least 5000ms');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

/**
 * Build configuration object from environment variables
 */
function buildConfig(): Config {
  const config: Config = {
    discord: {
      webhookUrl: process.env['DISCORD_WEBHOOK_URL'] ?? '',
      webhookCritical: process.env['DISCORD_WEBHOOK_CRITICAL'] || undefined,
      webhookWarning: process.env['DISCORD_WEBHOOK_WARNING'] || undefined,
      webhookInfo: process.env['DISCORD_WEBHOOK_INFO'] || undefined,
      username: process.env['DISCORD_USERNAME'] ?? 'SOC Server',
      avatarUrl: process.env['DISCORD_AVATAR_URL'] || undefined,
      mentionRoleId: process.env['DISCORD_MENTION_ROLE_ID'] || undefined,
      mentionUserId: process.env['DISCORD_MENTION_USER_ID'] || undefined,
    },

    monitoring: {
      interval: parseIntEnv(process.env['MONITOR_INTERVAL'], 60000),
      cpu: {
        warningThreshold: parseIntEnv(process.env['CPU_THRESHOLD_WARNING'], 70),
        criticalThreshold: parseIntEnv(process.env['CPU_THRESHOLD_CRITICAL'], 90),
      },
      memory: {
        warningThreshold: parseIntEnv(process.env['MEMORY_THRESHOLD_WARNING'], 75),
        criticalThreshold: parseIntEnv(process.env['MEMORY_THRESHOLD_CRITICAL'], 90),
      },
      disk: {
        warningThreshold: parseIntEnv(process.env['DISK_THRESHOLD_WARNING'], 80),
        criticalThreshold: parseIntEnv(process.env['DISK_THRESHOLD_CRITICAL'], 95),
      },
      network: {
        enabled: parseBoolEnv(process.env['NETWORK_MONITOR_ENABLED'], true),
        bandwidthThreshold: parseIntEnv(process.env['NETWORK_BANDWIDTH_THRESHOLD'], 100),
      },
    },

    security: {
      authMonitor: parseBoolEnv(process.env['SECURITY_AUTH_MONITOR'], true),
      fileMonitor: parseBoolEnv(process.env['SECURITY_FILE_MONITOR'], true),
      processMonitor: parseBoolEnv(process.env['SECURITY_PROCESS_MONITOR'], true),
      networkMonitor: parseBoolEnv(process.env['SECURITY_NETWORK_MONITOR'], true),
      fileWatchPaths: parseArrayEnv(process.env['FILE_WATCH_PATHS'], [
        '/etc/passwd',
        '/etc/shadow',
        '/etc/sudoers',
        '/etc/ssh/sshd_config',
      ]),
      customWatchPaths: parseArrayEnv(process.env['CUSTOM_WATCH_PATHS'], []),
      failedLoginThreshold: parseIntEnv(process.env['FAILED_LOGIN_THRESHOLD'], 5),
      failedLoginWindow: parseIntEnv(process.env['FAILED_LOGIN_WINDOW'], 300),
      sshLogPath: process.env['SSH_LOG_PATH'] ?? '/var/log/auth.log',
    },

    logging: {
      level: process.env['LOG_LEVEL'] ?? 'info',
      directory: process.env['LOG_DIR'] ?? path.join(process.cwd(), 'logs'),
      maxSize: process.env['LOG_MAX_SIZE'] ?? '20m',
      maxFiles: process.env['LOG_MAX_FILES'] ?? '14d',
      console: parseBoolEnv(process.env['LOG_CONSOLE'], true),
      file: parseBoolEnv(process.env['LOG_FILE'], true),
    },

    alerts: {
      cooldown: parseIntEnv(process.env['ALERT_COOLDOWN'], 300),
      maxPerHour: parseIntEnv(process.env['MAX_ALERTS_PER_HOUR'], 50),
      systemEnabled: parseBoolEnv(process.env['ALERT_SYSTEM_ENABLED'], true),
      securityEnabled: parseBoolEnv(process.env['ALERT_SECURITY_ENABLED'], true),
      networkEnabled: parseBoolEnv(process.env['ALERT_NETWORK_ENABLED'], true),
    },

    server: {
      port: parseIntEnv(process.env['API_PORT'], 3000),
      host: process.env['API_HOST'] ?? '0.0.0.0',
      apiKey: process.env['API_KEY'] ?? '',
      corsOrigins: parseArrayEnv(process.env['CORS_ORIGINS'], ['http://localhost:3000']),
    },

    nodeEnv: process.env['NODE_ENV'] ?? 'development',
    debugMode: parseBoolEnv(process.env['DEBUG_MODE'], false),
    healthCheckEnabled: parseBoolEnv(process.env['HEALTH_CHECK_ENABLED'], true),
  };

  return config;
}

// Build and export configuration
const config = buildConfig();

// Only validate in production or if explicitly requested
if (process.env['NODE_ENV'] === 'production' || process.env['VALIDATE_CONFIG'] === 'true') {
  validateConfig(config);
}

export default config;
export { validateConfig, buildConfig };
