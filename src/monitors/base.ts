/**
 * Base Monitor Class
 * Abstract class for all monitors to extend
 */

import { EventEmitter } from 'events';
import logger from '../utils/logger';
import { Monitor } from '../types';

export abstract class BaseMonitor extends EventEmitter implements Monitor {
  public name: string;
  protected interval: number;
  protected timer: NodeJS.Timeout | null = null;
  protected running: boolean = false;
  protected lastCheck: Date | null = null;

  constructor(name: string, interval: number) {
    super();
    this.name = name;
    this.interval = interval;
  }

  /**
   * Start the monitor
   */
  async start(): Promise<void> {
    if (this.running) {
      logger.warn(`${this.name} monitor is already running`);
      return;
    }

    logger.info(`Starting ${this.name} monitor (interval: ${this.interval}ms)`);
    this.running = true;

    // Run initial check
    await this.runCheck();

    // Schedule periodic checks
    this.timer = setInterval(() => {
      this.runCheck().catch(error => {
        logger.error(`Error in ${this.name} monitor check`, { error });
        this.emit('error', error);
      });
    }, this.interval);
  }

  /**
   * Stop the monitor
   */
  async stop(): Promise<void> {
    if (!this.running) {
      return;
    }

    logger.info(`Stopping ${this.name} monitor`);
    this.running = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    await this.cleanup();
  }

  /**
   * Check if monitor is running
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Get last check timestamp
   */
  getLastCheck(): Date | null {
    return this.lastCheck;
  }

  /**
   * Run a single check
   */
  protected async runCheck(): Promise<void> {
    try {
      await this.check();
      this.lastCheck = new Date();
    } catch (error) {
      logger.error(`${this.name} monitor check failed`, { error });
      this.emit('error', error);
    }
  }

  /**
   * Abstract check method - to be implemented by subclasses
   */
  protected abstract check(): Promise<void>;

  /**
   * Cleanup method - can be overridden by subclasses
   */
  protected async cleanup(): Promise<void> {
    // Default implementation does nothing
  }

  /**
   * Update interval
   */
  setInterval(interval: number): void {
    this.interval = interval;
    if (this.running) {
      // Restart with new interval
      this.stop().then(() => this.start()).catch(error => {
        logger.error(`Failed to restart ${this.name} monitor with new interval`, { error });
      });
    }
  }
}

export default BaseMonitor;
