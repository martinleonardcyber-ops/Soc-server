/**
 * SOC Server Logger
 * Advanced logging system with Winston and daily rotation
 */

import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import fs from 'fs';
import config from '../config';

// Ensure log directory exists
const logDir = config.logging.directory;
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Custom log format
const customFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ level, message, timestamp, stack, ...metadata }) => {
    let msg = `${timestamp} [${level.toUpperCase().padEnd(7)}] ${message}`;

    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }

    if (stack) {
      msg += `\n${stack}`;
    }

    return msg;
  })
);

// Console format with colors
const consoleFormat = winston.format.combine(
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ level, message, timestamp, ...metadata }) => {
    let msg = `${timestamp} ${level} ${message}`;

    if (Object.keys(metadata).length > 0 && config.debugMode) {
      msg += ` ${JSON.stringify(metadata)}`;
    }

    return msg;
  })
);

// Create transports array
const transports: winston.transport[] = [];

// Console transport
if (config.logging.console) {
  transports.push(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

// File transports with daily rotation
if (config.logging.file) {
  // Combined log file
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, 'soc-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      format: customFormat,
      level: config.logging.level,
    })
  );

  // Error log file
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      format: customFormat,
      level: 'error',
    })
  );

  // Security events log file
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, 'security-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      format: customFormat,
      level: 'info',
    })
  );
}

// Create the logger instance
const logger = winston.createLogger({
  level: config.logging.level,
  format: customFormat,
  transports,
  exitOnError: false,
});

// Add security-specific logging methods
interface SecurityLogger extends winston.Logger {
  security: (message: string, metadata?: Record<string, unknown>) => void;
  alert: (message: string, metadata?: Record<string, unknown>) => void;
  metric: (message: string, metadata?: Record<string, unknown>) => void;
}

const securityLogger = logger as SecurityLogger;

// Security event logging
securityLogger.security = (message: string, metadata?: Record<string, unknown>): void => {
  logger.info(`[SECURITY] ${message}`, { type: 'security', ...metadata });
};

// Alert logging
securityLogger.alert = (message: string, metadata?: Record<string, unknown>): void => {
  logger.warn(`[ALERT] ${message}`, { type: 'alert', ...metadata });
};

// Metric logging
securityLogger.metric = (message: string, metadata?: Record<string, unknown>): void => {
  logger.debug(`[METRIC] ${message}`, { type: 'metric', ...metadata });
};

export default securityLogger;
export { logger };
