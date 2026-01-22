/**
 * SOC Server - Main Entry Point
 * Security Operations Center for monitoring and alerting
 */

import os from 'os';
import config from './config';
import logger from './utils/logger';
import { systemMonitor, securityMonitor } from './monitors';
import { discordService, alertManager } from './services';
import { startServer } from './api/server';
import { AlertCategory } from './types';

// Package version
const VERSION = process.env['npm_package_version'] ?? '1.0.0';

/**
 * Display startup banner
 */
function displayBanner(): void {
  const banner = `
╔═══════════════════════════════════════════════════════════════╗
║                                                               ║
║   ███████╗ ██████╗  ██████╗    ███████╗███████╗██████╗ ██╗   ║
║   ██╔════╝██╔═══██╗██╔════╝    ██╔════╝██╔════╝██╔══██╗██║   ║
║   ███████╗██║   ██║██║         ███████╗█████╗  ██████╔╝██║   ║
║   ╚════██║██║   ██║██║         ╚════██║██╔══╝  ██╔══██╗╚═╝   ║
║   ███████║╚██████╔╝╚██████╗    ███████║███████╗██║  ██║██╗   ║
║   ╚══════╝ ╚═════╝  ╚═════╝    ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝   ║
║                                                               ║
║   Security Operations Center Server v${VERSION.padEnd(25)}║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
`;
  // Using process.stdout to display banner
  process.stdout.write(banner + '\n');
}

/**
 * Initialize and start all services
 */
async function start(): Promise<void> {
  displayBanner();

  logger.info('Starting SOC Server...', {
    version: VERSION,
    hostname: os.hostname(),
    platform: os.platform(),
    nodeVersion: process.version,
    environment: config.nodeEnv,
  });

  try {
    // Start API server
    logger.info('Starting API server...');
    await startServer();

    // Start system monitor
    logger.info('Starting system monitor...');
    await systemMonitor.start();

    // Start security monitor
    logger.info('Starting security monitor...');
    await securityMonitor.start();

    // Send startup notification to Discord
    if (config.discord.webhookUrl) {
      logger.info('Sending startup notification to Discord...');
      await discordService.sendStartupNotification(os.hostname(), VERSION);
    }

    logger.info('SOC Server started successfully', {
      api: `http://${config.server.host}:${config.server.port}`,
      monitoringInterval: `${config.monitoring.interval}ms`,
      discordWebhook: config.discord.webhookUrl ? 'configured' : 'not configured',
    });

    // Create startup alert
    await alertManager.info(
      'SOC Server Started',
      `Security Operations Center is now online and monitoring on ${os.hostname()}`,
      AlertCategory.SYSTEM,
      {
        version: VERSION,
        hostname: os.hostname(),
        platform: os.platform(),
      }
    );
  } catch (error) {
    logger.error('Failed to start SOC Server', { error });
    process.exit(1);
  }
}

/**
 * Graceful shutdown handler
 */
async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, initiating graceful shutdown...`);

  try {
    // Stop monitors
    logger.info('Stopping monitors...');
    await Promise.all([systemMonitor.stop(), securityMonitor.stop()]);

    // Send shutdown notification to Discord
    if (config.discord.webhookUrl) {
      logger.info('Sending shutdown notification to Discord...');
      await discordService.sendShutdownNotification(os.hostname(), `Received ${signal}`);
    }

    logger.info('SOC Server shut down gracefully');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error });
    process.exit(1);
  }
}

// Handle shutdown signals
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled promise rejection', { reason });
  process.exit(1);
});

// Start the application
start().catch((error: unknown) => {
  logger.error('Fatal error during startup', { error });
  process.exit(1);
});

export { start, shutdown };
