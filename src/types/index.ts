/**
 * SOC Server Type Definitions
 * Comprehensive types for the Security Operations Center
 */

// ===========================================
// Alert Types
// ===========================================

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertCategory {
  SYSTEM = 'system',
  SECURITY = 'security',
  NETWORK = 'network',
  APPLICATION = 'application',
  CUSTOM = 'custom',
}

export enum AlertStatus {
  NEW = 'new',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
}

export interface Alert {
  id: string;
  timestamp: Date;
  severity: AlertSeverity;
  category: AlertCategory;
  status: AlertStatus;
  title: string;
  description: string;
  source: string;
  metadata?: Record<string, unknown>;
  hostname: string;
  ipAddress?: string;
  acknowledged?: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  resolvedAt?: Date;
}

export interface AlertCreateInput {
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  description: string;
  source: string;
  metadata?: Record<string, unknown>;
}

// ===========================================
// System Monitoring Types
// ===========================================

export interface CPUMetrics {
  usage: number;
  cores: number;
  model: string;
  speed: number;
  loadAverage: number[];
  temperature?: number;
}

export interface MemoryMetrics {
  total: number;
  used: number;
  free: number;
  usagePercent: number;
  swapTotal: number;
  swapUsed: number;
  swapFree: number;
}

export interface DiskMetrics {
  filesystem: string;
  size: number;
  used: number;
  available: number;
  usagePercent: number;
  mountpoint: string;
}

export interface NetworkMetrics {
  interface: string;
  bytesReceived: number;
  bytesSent: number;
  packetsReceived: number;
  packetsSent: number;
  errorsReceived: number;
  errorsSent: number;
  rxSpeed: number;
  txSpeed: number;
}

export interface ProcessMetrics {
  pid: number;
  name: string;
  cpu: number;
  memory: number;
  user: string;
  started: Date;
  state: string;
  command: string;
}

export interface SystemMetrics {
  timestamp: Date;
  hostname: string;
  uptime: number;
  platform: string;
  release: string;
  cpu: CPUMetrics;
  memory: MemoryMetrics;
  disks: DiskMetrics[];
  network: NetworkMetrics[];
  processes: {
    total: number;
    running: number;
    sleeping: number;
    stopped: number;
    zombie: number;
  };
}

// ===========================================
// Security Monitoring Types
// ===========================================

export interface AuthEvent {
  timestamp: Date;
  type: 'login_success' | 'login_failure' | 'logout' | 'sudo' | 'ssh';
  username: string;
  sourceIP?: string;
  method?: string;
  success: boolean;
  details?: string;
}

export interface FileChangeEvent {
  timestamp: Date;
  type: 'create' | 'modify' | 'delete' | 'rename' | 'chmod' | 'chown';
  path: string;
  oldPath?: string;
  user?: string;
  permissions?: string;
  size?: number;
  hash?: string;
}

export interface NetworkConnectionEvent {
  timestamp: Date;
  type: 'new_connection' | 'connection_closed' | 'port_scan' | 'suspicious';
  protocol: 'tcp' | 'udp' | 'icmp';
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  remotePort: number;
  state: string;
  process?: string;
  pid?: number;
}

export interface SuspiciousActivity {
  timestamp: Date;
  type: string;
  severity: AlertSeverity;
  description: string;
  source: string;
  evidence: Record<string, unknown>;
  recommendation?: string;
}

// ===========================================
// Discord Webhook Types
// ===========================================

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbedFooter {
  text: string;
  icon_url?: string;
}

export interface DiscordEmbedAuthor {
  name: string;
  url?: string;
  icon_url?: string;
}

export interface DiscordEmbedThumbnail {
  url: string;
}

export interface DiscordEmbed {
  title?: string;
  description?: string;
  url?: string;
  timestamp?: string;
  color?: number;
  footer?: DiscordEmbedFooter;
  author?: DiscordEmbedAuthor;
  thumbnail?: DiscordEmbedThumbnail;
  fields?: DiscordEmbedField[];
}

export interface DiscordWebhookPayload {
  content?: string;
  username?: string;
  avatar_url?: string;
  embeds?: DiscordEmbed[];
  allowed_mentions?: {
    parse?: ('roles' | 'users' | 'everyone')[];
    roles?: string[];
    users?: string[];
  };
}

// ===========================================
// Configuration Types
// ===========================================

export interface DiscordConfig {
  webhookUrl: string;
  webhookCritical?: string;
  webhookWarning?: string;
  webhookInfo?: string;
  username: string;
  avatarUrl?: string;
  mentionRoleId?: string;
  mentionUserId?: string;
}

export interface MonitoringConfig {
  interval: number;
  cpu: {
    warningThreshold: number;
    criticalThreshold: number;
  };
  memory: {
    warningThreshold: number;
    criticalThreshold: number;
  };
  disk: {
    warningThreshold: number;
    criticalThreshold: number;
  };
  network: {
    enabled: boolean;
    bandwidthThreshold: number;
  };
}

export interface SecurityConfig {
  authMonitor: boolean;
  fileMonitor: boolean;
  processMonitor: boolean;
  networkMonitor: boolean;
  fileWatchPaths: string[];
  customWatchPaths: string[];
  failedLoginThreshold: number;
  failedLoginWindow: number;
  sshLogPath: string;
}

export interface LoggingConfig {
  level: string;
  directory: string;
  maxSize: string;
  maxFiles: string;
  console: boolean;
  file: boolean;
}

export interface AlertConfig {
  cooldown: number;
  maxPerHour: number;
  systemEnabled: boolean;
  securityEnabled: boolean;
  networkEnabled: boolean;
}

export interface ServerConfig {
  port: number;
  host: string;
  apiKey: string;
  corsOrigins: string[];
}

export interface Config {
  discord: DiscordConfig;
  monitoring: MonitoringConfig;
  security: SecurityConfig;
  logging: LoggingConfig;
  alerts: AlertConfig;
  server: ServerConfig;
  nodeEnv: string;
  debugMode: boolean;
  healthCheckEnabled: boolean;
}

// ===========================================
// API Types
// ===========================================

export interface APIResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
}

export interface PaginatedResponse<T> extends APIResponse<T[]> {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  version: string;
  uptime: number;
  timestamp: Date;
  checks: {
    discord: boolean;
    monitoring: boolean;
    api: boolean;
  };
}

// ===========================================
// Event Emitter Types
// ===========================================

export interface SOCEvents {
  'alert:created': Alert;
  'alert:updated': Alert;
  'alert:resolved': Alert;
  'metrics:collected': SystemMetrics;
  'security:auth': AuthEvent;
  'security:file': FileChangeEvent;
  'security:network': NetworkConnectionEvent;
  'security:suspicious': SuspiciousActivity;
  error: Error;
}

// ===========================================
// Monitor Interface
// ===========================================

export interface Monitor {
  name: string;
  start(): Promise<void>;
  stop(): Promise<void>;
  isRunning(): boolean;
  getLastCheck(): Date | null;
}
