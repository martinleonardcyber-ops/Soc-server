/**
 * Security Monitor
 * Monitors authentication events, file changes, and suspicious activities
 */

import fs from 'fs';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import chokidar, { FSWatcher } from 'chokidar';
import { BaseMonitor } from './base';
import { alertManager } from '../services/alertManager';
import { discordService } from '../services/discord';
import logger from '../utils/logger';
import config from '../config';
import {
  AuthEvent,
  FileChangeEvent,
  SuspiciousActivity,
  AlertCategory,
  AlertSeverity,
} from '../types';
import os from 'os';

interface FailedLoginTracker {
  count: number;
  timestamps: number[];
  lastAlerted: number;
}

export class SecurityMonitor extends BaseMonitor {
  private fileWatcher: FSWatcher | null = null;
  private logTailProcess: ChildProcess | null = null;
  private failedLogins: Map<string, FailedLoginTracker> = new Map();
  private hostname: string;
  private authEvents: AuthEvent[] = [];
  private fileEvents: FileChangeEvent[] = [];
  private suspiciousActivities: SuspiciousActivity[] = [];
  private readonly maxEventsSize = 1000;

  constructor() {
    super('Security', config.monitoring.interval);
    this.hostname = os.hostname();
  }

  /**
   * Start security monitoring
   */
  async start(): Promise<void> {
    logger.info('Starting Security Monitor');
    this.running = true;

    // Start file monitoring if enabled
    if (config.security.fileMonitor) {
      await this.startFileMonitoring();
    }

    // Start auth log monitoring if enabled
    if (config.security.authMonitor) {
      await this.startAuthMonitoring();
    }

    // Start periodic security checks
    this.timer = setInterval(() => {
      this.runCheck().catch(error => {
        logger.error('Error in security check', { error });
      });
    }, this.interval);

    // Run initial check
    await this.runCheck();
  }

  /**
   * Stop security monitoring
   */
  async stop(): Promise<void> {
    logger.info('Stopping Security Monitor');
    this.running = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    await this.stopFileMonitoring();
    await this.stopAuthMonitoring();
  }

  /**
   * Main check method
   */
  protected async check(): Promise<void> {
    // Clean old failed login data
    this.cleanOldFailedLogins();

    // Check for suspicious patterns
    await this.checkSuspiciousPatterns();

    // Log security status
    logger.metric('Security check completed', {
      failedLoginSources: this.failedLogins.size,
      recentAuthEvents: this.authEvents.slice(-10).length,
      recentFileChanges: this.fileEvents.slice(-10).length,
    });
  }

  /**
   * Start file change monitoring
   */
  private async startFileMonitoring(): Promise<void> {
    const watchPaths = [
      ...config.security.fileWatchPaths,
      ...config.security.customWatchPaths,
    ].filter(p => {
      // Only watch paths that exist
      try {
        fs.accessSync(p, fs.constants.R_OK);
        return true;
      } catch {
        logger.warn(`Cannot access path for monitoring: ${p}`);
        return false;
      }
    });

    if (watchPaths.length === 0) {
      logger.warn('No valid paths to monitor for file changes');
      return;
    }

    logger.info(`Starting file monitoring for ${watchPaths.length} paths`);

    this.fileWatcher = chokidar.watch(watchPaths, {
      persistent: true,
      ignoreInitial: true,
      followSymlinks: false,
      awaitWriteFinish: {
        stabilityThreshold: 2000,
        pollInterval: 100,
      },
    });

    this.fileWatcher
      .on('add', path => this.handleFileEvent('create', path))
      .on('change', path => this.handleFileEvent('modify', path))
      .on('unlink', path => this.handleFileEvent('delete', path))
      .on('error', error => {
        logger.error('File watcher error', { error });
      });
  }

  /**
   * Stop file monitoring
   */
  private async stopFileMonitoring(): Promise<void> {
    if (this.fileWatcher) {
      await this.fileWatcher.close();
      this.fileWatcher = null;
    }
  }

  /**
   * Handle file change event
   */
  private async handleFileEvent(
    type: 'create' | 'modify' | 'delete' | 'rename' | 'chmod' | 'chown',
    filePath: string
  ): Promise<void> {
    const event: FileChangeEvent = {
      timestamp: new Date(),
      type,
      path: filePath,
    };

    // Try to get file stats
    try {
      if (type !== 'delete') {
        const stats = fs.statSync(filePath);
        event.size = stats.size;
        event.permissions = stats.mode.toString(8);
      }
    } catch {
      // File might be deleted or inaccessible
    }

    // Store event
    this.fileEvents.push(event);
    if (this.fileEvents.length > this.maxEventsSize) {
      this.fileEvents.shift();
    }

    // Log event
    logger.security(`File ${type}: ${filePath}`, { type, path: filePath });

    // Emit event
    this.emit('file:change', event);

    // Check if this is a critical file
    const criticalFiles = [
      '/etc/passwd',
      '/etc/shadow',
      '/etc/sudoers',
      '/etc/ssh/sshd_config',
      '/etc/hosts',
      '/etc/crontab',
    ];

    if (criticalFiles.includes(filePath)) {
      // Send alert to Discord
      await discordService.sendFileChangeAlert(event, this.hostname);

      // Create critical alert
      await alertManager.warning(
        `Critical File ${type.charAt(0).toUpperCase() + type.slice(1)}`,
        `A critical system file has been ${type}d: ${filePath}`,
        AlertCategory.SECURITY,
        {
          file_path: filePath,
          action: type,
          permissions: event.permissions,
        }
      );
    }
  }

  /**
   * Start authentication log monitoring
   */
  private async startAuthMonitoring(): Promise<void> {
    const logPath = config.security.sshLogPath;

    // Check if log file exists
    try {
      fs.accessSync(logPath, fs.constants.R_OK);
    } catch {
      logger.warn(`Auth log not accessible: ${logPath}`);
      return;
    }

    logger.info(`Starting auth log monitoring: ${logPath}`);

    // Use tail to follow the log file
    this.logTailProcess = spawn('tail', ['-F', '-n', '0', logPath]);

    this.logTailProcess.stdout?.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter(Boolean);
      for (const line of lines) {
        this.parseAuthLogLine(line);
      }
    });

    this.logTailProcess.stderr?.on('data', (data: Buffer) => {
      logger.error('Auth log tail error', { error: data.toString() });
    });

    this.logTailProcess.on('error', error => {
      logger.error('Failed to start auth log monitoring', { error });
    });

    this.logTailProcess.on('exit', code => {
      if (this.running) {
        logger.warn(`Auth log tail process exited with code ${code}`);
      }
    });
  }

  /**
   * Stop auth monitoring
   */
  private async stopAuthMonitoring(): Promise<void> {
    if (this.logTailProcess) {
      this.logTailProcess.kill();
      this.logTailProcess = null;
    }
  }

  /**
   * Parse an authentication log line
   */
  private parseAuthLogLine(line: string): void {
    // SSH failed login pattern
    const sshFailedMatch = line.match(
      /sshd\[\d+\]: Failed (password|publickey) for (?:invalid user )?(\S+) from (\S+)/
    );
    if (sshFailedMatch) {
      this.handleAuthEvent({
        timestamp: new Date(),
        type: 'ssh',
        username: sshFailedMatch[2] ?? 'unknown',
        sourceIP: sshFailedMatch[3],
        method: sshFailedMatch[1],
        success: false,
        details: line,
      });
      return;
    }

    // SSH successful login pattern
    const sshSuccessMatch = line.match(
      /sshd\[\d+\]: Accepted (password|publickey) for (\S+) from (\S+)/
    );
    if (sshSuccessMatch) {
      this.handleAuthEvent({
        timestamp: new Date(),
        type: 'ssh',
        username: sshSuccessMatch[2] ?? 'unknown',
        sourceIP: sshSuccessMatch[3],
        method: sshSuccessMatch[1],
        success: true,
        details: line,
      });
      return;
    }

    // sudo usage pattern
    const sudoMatch = line.match(
      /sudo:\s+(\S+)\s+:.*COMMAND=(.+)/
    );
    if (sudoMatch) {
      this.handleAuthEvent({
        timestamp: new Date(),
        type: 'sudo',
        username: sudoMatch[1] ?? 'unknown',
        success: true,
        details: sudoMatch[2],
      });
      return;
    }

    // Invalid user pattern
    const invalidUserMatch = line.match(
      /sshd\[\d+\]: Invalid user (\S+) from (\S+)/
    );
    if (invalidUserMatch) {
      this.handleAuthEvent({
        timestamp: new Date(),
        type: 'ssh',
        username: invalidUserMatch[1] ?? 'unknown',
        sourceIP: invalidUserMatch[2],
        success: false,
        details: 'Invalid user attempt',
      });
      return;
    }

    // Connection closed by authenticating user
    const authClosedMatch = line.match(
      /sshd\[\d+\]: Connection closed by authenticating user (\S+) (\S+)/
    );
    if (authClosedMatch) {
      this.handleAuthEvent({
        timestamp: new Date(),
        type: 'ssh',
        username: authClosedMatch[1] ?? 'unknown',
        sourceIP: authClosedMatch[2],
        success: false,
        details: 'Connection closed during authentication',
      });
    }
  }

  /**
   * Handle authentication event
   */
  private async handleAuthEvent(event: AuthEvent): Promise<void> {
    // Store event
    this.authEvents.push(event);
    if (this.authEvents.length > this.maxEventsSize) {
      this.authEvents.shift();
    }

    // Emit event
    this.emit('auth', event);

    // Log event
    logger.security(`Auth ${event.type}: ${event.success ? 'success' : 'failure'}`, {
      username: event.username,
      sourceIP: event.sourceIP,
      method: event.method,
    });

    // Track failed logins
    if (!event.success && event.sourceIP) {
      await this.trackFailedLogin(event);
    }

    // Send successful SSH logins to Discord
    if (event.success && event.type === 'ssh') {
      await discordService.sendAuthAlert(event, this.hostname);
    }
  }

  /**
   * Track failed login attempts
   */
  private async trackFailedLogin(event: AuthEvent): Promise<void> {
    const key = event.sourceIP ?? event.username;
    const now = Date.now();
    const windowMs = config.security.failedLoginWindow * 1000;

    let tracker = this.failedLogins.get(key);
    if (!tracker) {
      tracker = { count: 0, timestamps: [], lastAlerted: 0 };
      this.failedLogins.set(key, tracker);
    }

    // Add timestamp
    tracker.timestamps.push(now);

    // Remove old timestamps
    tracker.timestamps = tracker.timestamps.filter(t => now - t < windowMs);
    tracker.count = tracker.timestamps.length;

    // Check if threshold exceeded
    if (tracker.count >= config.security.failedLoginThreshold) {
      // Only alert once per window
      if (now - tracker.lastAlerted > windowMs) {
        tracker.lastAlerted = now;

        const activity: SuspiciousActivity = {
          timestamp: new Date(),
          type: 'brute_force_attempt',
          severity: AlertSeverity.CRITICAL,
          description: `Multiple failed login attempts detected from ${event.sourceIP ?? 'unknown'}`,
          source: event.sourceIP ?? event.username,
          evidence: {
            failed_attempts: tracker.count,
            window_seconds: config.security.failedLoginWindow,
            username: event.username,
            source_ip: event.sourceIP,
          },
          recommendation: `Consider blocking IP ${event.sourceIP} temporarily or implementing fail2ban`,
        };

        await this.handleSuspiciousActivity(activity);
      }
    }
  }

  /**
   * Clean old failed login data
   */
  private cleanOldFailedLogins(): void {
    const now = Date.now();
    const windowMs = config.security.failedLoginWindow * 1000;

    for (const [key, tracker] of this.failedLogins.entries()) {
      tracker.timestamps = tracker.timestamps.filter(t => now - t < windowMs);
      tracker.count = tracker.timestamps.length;

      if (tracker.count === 0) {
        this.failedLogins.delete(key);
      }
    }
  }

  /**
   * Check for suspicious patterns
   */
  private async checkSuspiciousPatterns(): Promise<void> {
    // Check for unusual number of authentication events
    const recentAuthEvents = this.authEvents.filter(
      e => Date.now() - e.timestamp.getTime() < 300000 // Last 5 minutes
    );

    const failedCount = recentAuthEvents.filter(e => !e.success).length;
    const uniqueSources = new Set(recentAuthEvents.filter(e => e.sourceIP).map(e => e.sourceIP));

    // Alert if many failures from many sources (distributed attack)
    if (failedCount > 20 && uniqueSources.size > 5) {
      const activity: SuspiciousActivity = {
        timestamp: new Date(),
        type: 'distributed_attack',
        severity: AlertSeverity.EMERGENCY,
        description: 'Possible distributed brute force attack detected',
        source: 'multiple',
        evidence: {
          failed_attempts: failedCount,
          unique_sources: uniqueSources.size,
          time_window: '5 minutes',
        },
        recommendation: 'Review firewall rules and consider enabling rate limiting',
      };

      await this.handleSuspiciousActivity(activity);
    }
  }

  /**
   * Handle suspicious activity
   */
  private async handleSuspiciousActivity(activity: SuspiciousActivity): Promise<void> {
    // Store activity
    this.suspiciousActivities.push(activity);
    if (this.suspiciousActivities.length > this.maxEventsSize) {
      this.suspiciousActivities.shift();
    }

    // Emit event
    this.emit('suspicious', activity);

    // Log
    logger.security(`Suspicious activity: ${activity.type}`, {
      severity: activity.severity,
      source: activity.source,
    });

    // Send to Discord
    await discordService.sendSuspiciousActivityAlert(activity, this.hostname);

    // Create alert
    await alertManager.createAlert({
      severity: activity.severity,
      category: AlertCategory.SECURITY,
      title: `Suspicious Activity: ${activity.type}`,
      description: activity.description,
      source: activity.source,
      metadata: activity.evidence,
    });
  }

  /**
   * Get authentication events
   */
  getAuthEvents(limit?: number): AuthEvent[] {
    const events = [...this.authEvents].reverse();
    return limit ? events.slice(0, limit) : events;
  }

  /**
   * Get file change events
   */
  getFileEvents(limit?: number): FileChangeEvent[] {
    const events = [...this.fileEvents].reverse();
    return limit ? events.slice(0, limit) : events;
  }

  /**
   * Get suspicious activities
   */
  getSuspiciousActivities(limit?: number): SuspiciousActivity[] {
    const activities = [...this.suspiciousActivities].reverse();
    return limit ? activities.slice(0, limit) : activities;
  }

  /**
   * Get failed login statistics
   */
  getFailedLoginStats(): { source: string; count: number }[] {
    return Array.from(this.failedLogins.entries())
      .map(([source, tracker]) => ({
        source,
        count: tracker.count,
      }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Manual security event logging
   */
  async logSecurityEvent(
    type: string,
    description: string,
    severity: AlertSeverity = AlertSeverity.INFO,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const activity: SuspiciousActivity = {
      timestamp: new Date(),
      type,
      severity,
      description,
      source: 'manual',
      evidence: metadata ?? {},
    };

    await this.handleSuspiciousActivity(activity);
  }
}

// Export singleton instance
export const securityMonitor = new SecurityMonitor();
export default securityMonitor;
