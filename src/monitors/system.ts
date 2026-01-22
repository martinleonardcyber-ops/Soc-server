/**
 * System Monitor
 * Monitors CPU, Memory, Disk, and Network usage
 */

import os from 'os';
import si from 'systeminformation';
import { BaseMonitor } from './base';
import { alertManager } from '../services/alertManager';
import { discordService } from '../services/discord';
import logger from '../utils/logger';
import config from '../config';
import {
  SystemMetrics,
  CPUMetrics,
  MemoryMetrics,
  DiskMetrics,
  NetworkMetrics,
  AlertCategory,
  AlertSeverity,
} from '../types';

// Track previous values for comparison
interface PreviousMetrics {
  cpu: number;
  memory: number;
  disks: Map<string, number>;
}

export class SystemMonitor extends BaseMonitor {
  private previousMetrics: PreviousMetrics = {
    cpu: 0,
    memory: 0,
    disks: new Map(),
  };
  private hostname: string;
  private alertedThresholds: Set<string> = new Set();
  private metricsHistory: SystemMetrics[] = [];
  private readonly maxHistorySize = 60; // Keep last 60 readings

  constructor() {
    super('System', config.monitoring.interval);
    this.hostname = os.hostname();
  }

  /**
   * Main check method
   */
  protected async check(): Promise<void> {
    try {
      const metrics = await this.collectMetrics();

      // Store in history
      this.metricsHistory.push(metrics);
      if (this.metricsHistory.length > this.maxHistorySize) {
        this.metricsHistory.shift();
      }

      // Emit metrics event
      this.emit('metrics', metrics);

      // Log metrics
      logger.metric('System metrics collected', {
        cpu: metrics.cpu.usage.toFixed(1),
        memory: metrics.memory.usagePercent.toFixed(1),
        uptime: metrics.uptime,
      });

      // Check thresholds and create alerts
      await this.checkThresholds(metrics);

      // Update previous metrics
      this.previousMetrics.cpu = metrics.cpu.usage;
      this.previousMetrics.memory = metrics.memory.usagePercent;
      for (const disk of metrics.disks) {
        this.previousMetrics.disks.set(disk.mountpoint, disk.usagePercent);
      }
    } catch (error) {
      logger.error('Failed to collect system metrics', { error });
      throw error;
    }
  }

  /**
   * Collect all system metrics
   */
  async collectMetrics(): Promise<SystemMetrics> {
    const [cpu, memory, disks, network, processes, osInfo, time] = await Promise.all([
      this.getCPUMetrics(),
      this.getMemoryMetrics(),
      this.getDiskMetrics(),
      this.getNetworkMetrics(),
      si.processes(),
      si.osInfo(),
      si.time(),
    ]);

    return {
      timestamp: new Date(),
      hostname: this.hostname,
      uptime: time.uptime,
      platform: osInfo.platform,
      release: osInfo.release,
      cpu,
      memory,
      disks,
      network,
      processes: {
        total: processes.all,
        running: processes.running,
        sleeping: processes.sleeping,
        stopped: processes.blocked,
        zombie: processes.unknown,
      },
    };
  }

  /**
   * Get CPU metrics
   */
  private async getCPUMetrics(): Promise<CPUMetrics> {
    const [load, cpuInfo, cpuTemp] = await Promise.all([
      si.currentLoad(),
      si.cpu(),
      si.cpuTemperature(),
    ]);

    return {
      usage: load.currentLoad,
      cores: cpuInfo.cores,
      model: `${cpuInfo.manufacturer} ${cpuInfo.brand}`,
      speed: cpuInfo.speed,
      loadAverage: os.loadavg(),
      temperature: cpuTemp.main ?? undefined,
    };
  }

  /**
   * Get memory metrics
   */
  private async getMemoryMetrics(): Promise<MemoryMetrics> {
    const mem = await si.mem();

    return {
      total: mem.total,
      used: mem.used,
      free: mem.free,
      usagePercent: (mem.used / mem.total) * 100,
      swapTotal: mem.swaptotal,
      swapUsed: mem.swapused,
      swapFree: mem.swapfree,
    };
  }

  /**
   * Get disk metrics
   */
  private async getDiskMetrics(): Promise<DiskMetrics[]> {
    const disks = await si.fsSize();

    return disks
      .filter(disk => disk.size > 0)
      .map(disk => ({
        filesystem: disk.fs,
        size: disk.size,
        used: disk.used,
        available: disk.available,
        usagePercent: disk.use,
        mountpoint: disk.mount,
      }));
  }

  /**
   * Get network metrics
   */
  private async getNetworkMetrics(): Promise<NetworkMetrics[]> {
    const [interfaces, stats] = await Promise.all([
      si.networkInterfaces(),
      si.networkStats(),
    ]);

    return stats
      .filter(stat => {
        const iface = Array.isArray(interfaces)
          ? interfaces.find(i => i.iface === stat.iface)
          : undefined;
        return iface && !iface.internal;
      })
      .map(stat => ({
        interface: stat.iface,
        bytesReceived: stat.rx_bytes,
        bytesSent: stat.tx_bytes,
        packetsReceived: stat.rx_dropped + stat.rx_errors,
        packetsSent: stat.tx_dropped + stat.tx_errors,
        errorsReceived: stat.rx_errors,
        errorsSent: stat.tx_errors,
        rxSpeed: stat.rx_sec,
        txSpeed: stat.tx_sec,
      }));
  }

  /**
   * Check thresholds and create alerts
   */
  private async checkThresholds(metrics: SystemMetrics): Promise<void> {
    // CPU threshold check
    await this.checkCPUThreshold(metrics.cpu.usage);

    // Memory threshold check
    await this.checkMemoryThreshold(metrics.memory.usagePercent);

    // Disk threshold checks
    for (const disk of metrics.disks) {
      await this.checkDiskThreshold(disk);
    }
  }

  /**
   * Check CPU threshold
   */
  private async checkCPUThreshold(usage: number): Promise<void> {
    const { warningThreshold, criticalThreshold } = config.monitoring.cpu;
    const alertKey = 'cpu';

    if (usage >= criticalThreshold) {
      if (!this.alertedThresholds.has(`${alertKey}:critical`)) {
        await alertManager.critical(
          'Critical CPU Usage',
          `CPU usage has reached ${usage.toFixed(1)}%, exceeding the critical threshold of ${criticalThreshold}%`,
          AlertCategory.SYSTEM,
          {
            cpu_usage: usage.toFixed(1),
            threshold: criticalThreshold,
            load_average: os.loadavg().join(', '),
          }
        );
        this.alertedThresholds.add(`${alertKey}:critical`);
        this.alertedThresholds.delete(`${alertKey}:warning`);
      }
    } else if (usage >= warningThreshold) {
      if (!this.alertedThresholds.has(`${alertKey}:warning`)) {
        await alertManager.warning(
          'High CPU Usage',
          `CPU usage has reached ${usage.toFixed(1)}%, exceeding the warning threshold of ${warningThreshold}%`,
          AlertCategory.SYSTEM,
          {
            cpu_usage: usage.toFixed(1),
            threshold: warningThreshold,
            load_average: os.loadavg().join(', '),
          }
        );
        this.alertedThresholds.add(`${alertKey}:warning`);
      }
      this.alertedThresholds.delete(`${alertKey}:critical`);
    } else {
      // Clear alert states when back to normal
      if (this.alertedThresholds.has(`${alertKey}:warning`) || this.alertedThresholds.has(`${alertKey}:critical`)) {
        await alertManager.info(
          'CPU Usage Normalized',
          `CPU usage has returned to normal levels (${usage.toFixed(1)}%)`,
          AlertCategory.SYSTEM,
          { cpu_usage: usage.toFixed(1) }
        );
        this.alertedThresholds.delete(`${alertKey}:warning`);
        this.alertedThresholds.delete(`${alertKey}:critical`);
      }
    }
  }

  /**
   * Check memory threshold
   */
  private async checkMemoryThreshold(usage: number): Promise<void> {
    const { warningThreshold, criticalThreshold } = config.monitoring.memory;
    const alertKey = 'memory';

    if (usage >= criticalThreshold) {
      if (!this.alertedThresholds.has(`${alertKey}:critical`)) {
        await alertManager.critical(
          'Critical Memory Usage',
          `Memory usage has reached ${usage.toFixed(1)}%, exceeding the critical threshold of ${criticalThreshold}%`,
          AlertCategory.SYSTEM,
          {
            memory_usage: usage.toFixed(1),
            threshold: criticalThreshold,
          }
        );
        this.alertedThresholds.add(`${alertKey}:critical`);
        this.alertedThresholds.delete(`${alertKey}:warning`);
      }
    } else if (usage >= warningThreshold) {
      if (!this.alertedThresholds.has(`${alertKey}:warning`)) {
        await alertManager.warning(
          'High Memory Usage',
          `Memory usage has reached ${usage.toFixed(1)}%, exceeding the warning threshold of ${warningThreshold}%`,
          AlertCategory.SYSTEM,
          {
            memory_usage: usage.toFixed(1),
            threshold: warningThreshold,
          }
        );
        this.alertedThresholds.add(`${alertKey}:warning`);
      }
      this.alertedThresholds.delete(`${alertKey}:critical`);
    } else {
      if (this.alertedThresholds.has(`${alertKey}:warning`) || this.alertedThresholds.has(`${alertKey}:critical`)) {
        await alertManager.info(
          'Memory Usage Normalized',
          `Memory usage has returned to normal levels (${usage.toFixed(1)}%)`,
          AlertCategory.SYSTEM,
          { memory_usage: usage.toFixed(1) }
        );
        this.alertedThresholds.delete(`${alertKey}:warning`);
        this.alertedThresholds.delete(`${alertKey}:critical`);
      }
    }
  }

  /**
   * Check disk threshold
   */
  private async checkDiskThreshold(disk: DiskMetrics): Promise<void> {
    const { warningThreshold, criticalThreshold } = config.monitoring.disk;
    const alertKey = `disk:${disk.mountpoint}`;

    if (disk.usagePercent >= criticalThreshold) {
      if (!this.alertedThresholds.has(`${alertKey}:critical`)) {
        await alertManager.critical(
          'Critical Disk Usage',
          `Disk ${disk.mountpoint} usage has reached ${disk.usagePercent.toFixed(1)}%, exceeding the critical threshold of ${criticalThreshold}%`,
          AlertCategory.SYSTEM,
          {
            disk_mountpoint: disk.mountpoint,
            disk_usage: disk.usagePercent.toFixed(1),
            disk_available: this.formatBytes(disk.available),
            threshold: criticalThreshold,
          }
        );
        this.alertedThresholds.add(`${alertKey}:critical`);
        this.alertedThresholds.delete(`${alertKey}:warning`);
      }
    } else if (disk.usagePercent >= warningThreshold) {
      if (!this.alertedThresholds.has(`${alertKey}:warning`)) {
        await alertManager.warning(
          'High Disk Usage',
          `Disk ${disk.mountpoint} usage has reached ${disk.usagePercent.toFixed(1)}%, exceeding the warning threshold of ${warningThreshold}%`,
          AlertCategory.SYSTEM,
          {
            disk_mountpoint: disk.mountpoint,
            disk_usage: disk.usagePercent.toFixed(1),
            disk_available: this.formatBytes(disk.available),
            threshold: warningThreshold,
          }
        );
        this.alertedThresholds.add(`${alertKey}:warning`);
      }
      this.alertedThresholds.delete(`${alertKey}:critical`);
    } else {
      if (this.alertedThresholds.has(`${alertKey}:warning`) || this.alertedThresholds.has(`${alertKey}:critical`)) {
        await alertManager.info(
          'Disk Usage Normalized',
          `Disk ${disk.mountpoint} usage has returned to normal levels (${disk.usagePercent.toFixed(1)}%)`,
          AlertCategory.SYSTEM,
          {
            disk_mountpoint: disk.mountpoint,
            disk_usage: disk.usagePercent.toFixed(1),
          }
        );
        this.alertedThresholds.delete(`${alertKey}:warning`);
        this.alertedThresholds.delete(`${alertKey}:critical`);
      }
    }
  }

  /**
   * Format bytes to human readable
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) {
      return '0 B';
    }
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Get current metrics without triggering alerts
   */
  async getCurrentMetrics(): Promise<SystemMetrics> {
    return this.collectMetrics();
  }

  /**
   * Get metrics history
   */
  getHistory(): SystemMetrics[] {
    return [...this.metricsHistory];
  }

  /**
   * Get hostname
   */
  getHostname(): string {
    return this.hostname;
  }

  /**
   * Send a metrics report to Discord
   */
  async sendMetricsReport(): Promise<boolean> {
    const metrics = await this.collectMetrics();
    return discordService.sendMetricsReport(metrics);
  }
}

// Export singleton instance
export const systemMonitor = new SystemMonitor();
export default systemMonitor;
