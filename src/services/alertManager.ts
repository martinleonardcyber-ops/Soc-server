/**
 * Alert Manager Service
 * Centralized alert creation, storage, and management
 */

import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import os from 'os';
import {
  Alert,
  AlertCreateInput,
  AlertStatus,
  AlertSeverity,
  AlertCategory,
  SOCEvents,
} from '../types';
import { discordService } from './discord';
import logger from '../utils/logger';
import config from '../config';

/**
 * Alert Manager Class
 * Handles all alert operations
 */
export class AlertManager extends EventEmitter {
  private static instance: AlertManager;
  private alerts: Map<string, Alert> = new Map();
  private hostname: string;

  private constructor() {
    super();
    this.hostname = os.hostname();
  }

  public static getInstance(): AlertManager {
    if (!AlertManager.instance) {
      AlertManager.instance = new AlertManager();
    }
    return AlertManager.instance;
  }

  /**
   * Create and dispatch a new alert
   */
  async createAlert(input: AlertCreateInput): Promise<Alert> {
    const alert: Alert = {
      id: uuidv4(),
      timestamp: new Date(),
      severity: input.severity,
      category: input.category,
      status: AlertStatus.NEW,
      title: input.title,
      description: input.description,
      source: input.source,
      metadata: input.metadata,
      hostname: this.hostname,
      acknowledged: false,
    };

    // Store alert
    this.alerts.set(alert.id, alert);

    // Log alert
    logger.security(`Alert created: ${alert.title}`, {
      alertId: alert.id,
      severity: alert.severity,
      category: alert.category,
    });

    // Emit event
    this.emit('alert:created', alert);

    // Send to Discord if enabled for this category
    const shouldSendDiscord = this.shouldSendToDiscord(alert);
    if (shouldSendDiscord) {
      try {
        await discordService.sendAlert(alert);
      } catch (error) {
        logger.error('Failed to send alert to Discord', { error, alertId: alert.id });
      }
    }

    return alert;
  }

  /**
   * Check if alert should be sent to Discord
   */
  private shouldSendToDiscord(alert: Alert): boolean {
    switch (alert.category) {
      case AlertCategory.SYSTEM:
        return config.alerts.systemEnabled;
      case AlertCategory.SECURITY:
        return config.alerts.securityEnabled;
      case AlertCategory.NETWORK:
        return config.alerts.networkEnabled;
      default:
        return true;
    }
  }

  /**
   * Quick alert creation helpers
   */
  async info(
    title: string,
    description: string,
    category: AlertCategory = AlertCategory.SYSTEM,
    metadata?: Record<string, unknown>
  ): Promise<Alert> {
    return this.createAlert({
      severity: AlertSeverity.INFO,
      category,
      title,
      description,
      source: 'system',
      metadata,
    });
  }

  async warning(
    title: string,
    description: string,
    category: AlertCategory = AlertCategory.SYSTEM,
    metadata?: Record<string, unknown>
  ): Promise<Alert> {
    return this.createAlert({
      severity: AlertSeverity.WARNING,
      category,
      title,
      description,
      source: 'system',
      metadata,
    });
  }

  async critical(
    title: string,
    description: string,
    category: AlertCategory = AlertCategory.SYSTEM,
    metadata?: Record<string, unknown>
  ): Promise<Alert> {
    return this.createAlert({
      severity: AlertSeverity.CRITICAL,
      category,
      title,
      description,
      source: 'system',
      metadata,
    });
  }

  async emergency(
    title: string,
    description: string,
    category: AlertCategory = AlertCategory.SECURITY,
    metadata?: Record<string, unknown>
  ): Promise<Alert> {
    return this.createAlert({
      severity: AlertSeverity.EMERGENCY,
      category,
      title,
      description,
      source: 'system',
      metadata,
    });
  }

  /**
   * Get alert by ID
   */
  getAlert(id: string): Alert | undefined {
    return this.alerts.get(id);
  }

  /**
   * Get all alerts
   */
  getAllAlerts(): Alert[] {
    return Array.from(this.alerts.values()).sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );
  }

  /**
   * Get alerts by severity
   */
  getAlertsBySeverity(severity: AlertSeverity): Alert[] {
    return this.getAllAlerts().filter(alert => alert.severity === severity);
  }

  /**
   * Get alerts by category
   */
  getAlertsByCategory(category: AlertCategory): Alert[] {
    return this.getAllAlerts().filter(alert => alert.category === category);
  }

  /**
   * Get alerts by status
   */
  getAlertsByStatus(status: AlertStatus): Alert[] {
    return this.getAllAlerts().filter(alert => alert.status === status);
  }

  /**
   * Get recent alerts (last N minutes)
   */
  getRecentAlerts(minutes: number = 60): Alert[] {
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);
    return this.getAllAlerts().filter(alert => alert.timestamp > cutoff);
  }

  /**
   * Get unacknowledged alerts
   */
  getUnacknowledgedAlerts(): Alert[] {
    return this.getAllAlerts().filter(alert => !alert.acknowledged);
  }

  /**
   * Acknowledge an alert
   */
  acknowledgeAlert(id: string, acknowledgedBy: string = 'system'): Alert | undefined {
    const alert = this.alerts.get(id);
    if (!alert) {
      return undefined;
    }

    alert.acknowledged = true;
    alert.acknowledgedBy = acknowledgedBy;
    alert.acknowledgedAt = new Date();
    alert.status = AlertStatus.ACKNOWLEDGED;

    this.emit('alert:updated', alert);
    logger.info(`Alert acknowledged: ${alert.title}`, { alertId: id, acknowledgedBy });

    return alert;
  }

  /**
   * Update alert status
   */
  updateAlertStatus(id: string, status: AlertStatus): Alert | undefined {
    const alert = this.alerts.get(id);
    if (!alert) {
      return undefined;
    }

    const oldStatus = alert.status;
    alert.status = status;

    if (status === AlertStatus.RESOLVED) {
      alert.resolvedAt = new Date();
      this.emit('alert:resolved', alert);
    } else {
      this.emit('alert:updated', alert);
    }

    logger.info(`Alert status updated: ${oldStatus} -> ${status}`, { alertId: id });

    return alert;
  }

  /**
   * Delete an alert
   */
  deleteAlert(id: string): boolean {
    const deleted = this.alerts.delete(id);
    if (deleted) {
      logger.info(`Alert deleted`, { alertId: id });
    }
    return deleted;
  }

  /**
   * Clear old alerts (older than N days)
   */
  clearOldAlerts(days: number = 7): number {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    let count = 0;

    for (const [id, alert] of this.alerts.entries()) {
      if (alert.timestamp < cutoff) {
        this.alerts.delete(id);
        count++;
      }
    }

    if (count > 0) {
      logger.info(`Cleared ${count} old alerts`);
    }

    return count;
  }

  /**
   * Get alert statistics
   */
  getStatistics(): {
    total: number;
    bySeverity: Record<AlertSeverity, number>;
    byCategory: Record<AlertCategory, number>;
    byStatus: Record<AlertStatus, number>;
    unacknowledged: number;
    lastHour: number;
    last24Hours: number;
  } {
    const alerts = this.getAllAlerts();
    const now = Date.now();
    const hourAgo = now - 3600000;
    const dayAgo = now - 86400000;

    const bySeverity = {} as Record<AlertSeverity, number>;
    const byCategory = {} as Record<AlertCategory, number>;
    const byStatus = {} as Record<AlertStatus, number>;

    // Initialize counters
    Object.values(AlertSeverity).forEach(s => (bySeverity[s] = 0));
    Object.values(AlertCategory).forEach(c => (byCategory[c] = 0));
    Object.values(AlertStatus).forEach(s => (byStatus[s] = 0));

    let unacknowledged = 0;
    let lastHour = 0;
    let last24Hours = 0;

    for (const alert of alerts) {
      bySeverity[alert.severity]++;
      byCategory[alert.category]++;
      byStatus[alert.status]++;

      if (!alert.acknowledged) {
        unacknowledged++;
      }

      const timestamp = alert.timestamp.getTime();
      if (timestamp > hourAgo) {
        lastHour++;
      }
      if (timestamp > dayAgo) {
        last24Hours++;
      }
    }

    return {
      total: alerts.length,
      bySeverity,
      byCategory,
      byStatus,
      unacknowledged,
      lastHour,
      last24Hours,
    };
  }

  /**
   * Get hostname
   */
  getHostname(): string {
    return this.hostname;
  }
}

// Export singleton instance
export const alertManager = AlertManager.getInstance();
export default alertManager;
