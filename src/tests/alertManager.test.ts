/**
 * Alert Manager Tests
 */

import { AlertManager } from '../services/alertManager';
import { AlertSeverity, AlertCategory, AlertStatus } from '../types';

// Mock Discord service
jest.mock('../services/discord', () => ({
  discordService: {
    sendAlert: jest.fn().mockResolvedValue(true),
  },
}));

describe('AlertManager', () => {
  let alertManager: AlertManager;

  beforeEach(() => {
    // Get fresh instance
    alertManager = AlertManager.getInstance();
  });

  describe('createAlert', () => {
    it('should create an alert with correct properties', async () => {
      const alert = await alertManager.createAlert({
        severity: AlertSeverity.WARNING,
        category: AlertCategory.SYSTEM,
        title: 'Test Alert',
        description: 'This is a test alert',
        source: 'test',
      });

      expect(alert).toBeDefined();
      expect(alert.id).toBeDefined();
      expect(alert.title).toBe('Test Alert');
      expect(alert.severity).toBe(AlertSeverity.WARNING);
      expect(alert.category).toBe(AlertCategory.SYSTEM);
      expect(alert.status).toBe(AlertStatus.NEW);
      expect(alert.acknowledged).toBe(false);
    });

    it('should include metadata when provided', async () => {
      const metadata = { key: 'value', count: 42 };
      const alert = await alertManager.createAlert({
        severity: AlertSeverity.INFO,
        category: AlertCategory.CUSTOM,
        title: 'Test',
        description: 'Test',
        source: 'test',
        metadata,
      });

      expect(alert.metadata).toEqual(metadata);
    });
  });

  describe('getAlert', () => {
    it('should retrieve an alert by ID', async () => {
      const created = await alertManager.createAlert({
        severity: AlertSeverity.INFO,
        category: AlertCategory.SYSTEM,
        title: 'Test',
        description: 'Test',
        source: 'test',
      });

      const retrieved = alertManager.getAlert(created.id);
      expect(retrieved).toEqual(created);
    });

    it('should return undefined for non-existent ID', () => {
      const alert = alertManager.getAlert('non-existent-id');
      expect(alert).toBeUndefined();
    });
  });

  describe('acknowledgeAlert', () => {
    it('should acknowledge an alert', async () => {
      const alert = await alertManager.createAlert({
        severity: AlertSeverity.INFO,
        category: AlertCategory.SYSTEM,
        title: 'Test',
        description: 'Test',
        source: 'test',
      });

      const acknowledged = alertManager.acknowledgeAlert(alert.id, 'test-user');

      expect(acknowledged).toBeDefined();
      expect(acknowledged?.acknowledged).toBe(true);
      expect(acknowledged?.acknowledgedBy).toBe('test-user');
      expect(acknowledged?.status).toBe(AlertStatus.ACKNOWLEDGED);
    });
  });

  describe('updateAlertStatus', () => {
    it('should update alert status', async () => {
      const alert = await alertManager.createAlert({
        severity: AlertSeverity.INFO,
        category: AlertCategory.SYSTEM,
        title: 'Test',
        description: 'Test',
        source: 'test',
      });

      const updated = alertManager.updateAlertStatus(alert.id, AlertStatus.RESOLVED);

      expect(updated).toBeDefined();
      expect(updated?.status).toBe(AlertStatus.RESOLVED);
      expect(updated?.resolvedAt).toBeDefined();
    });
  });

  describe('getStatistics', () => {
    it('should return correct statistics', async () => {
      const stats = alertManager.getStatistics();

      expect(stats).toHaveProperty('total');
      expect(stats).toHaveProperty('bySeverity');
      expect(stats).toHaveProperty('byCategory');
      expect(stats).toHaveProperty('byStatus');
      expect(stats).toHaveProperty('unacknowledged');
      expect(stats).toHaveProperty('lastHour');
      expect(stats).toHaveProperty('last24Hours');
    });
  });

  describe('helper methods', () => {
    it('info() should create info alert', async () => {
      const alert = await alertManager.info('Info Title', 'Info Description');
      expect(alert.severity).toBe(AlertSeverity.INFO);
    });

    it('warning() should create warning alert', async () => {
      const alert = await alertManager.warning('Warning Title', 'Warning Description');
      expect(alert.severity).toBe(AlertSeverity.WARNING);
    });

    it('critical() should create critical alert', async () => {
      const alert = await alertManager.critical('Critical Title', 'Critical Description');
      expect(alert.severity).toBe(AlertSeverity.CRITICAL);
    });

    it('emergency() should create emergency alert', async () => {
      const alert = await alertManager.emergency('Emergency Title', 'Emergency Description');
      expect(alert.severity).toBe(AlertSeverity.EMERGENCY);
    });
  });
});
