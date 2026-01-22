# 🛡️ SOC Server

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue)](https://www.docker.com/)

A comprehensive **Security Operations Center (SOC)** server that monitors system health, detects security threats, and sends real-time alerts to Discord webhooks.

```
╔═══════════════════════════════════════════════════════════════╗
║   ███████╗ ██████╗  ██████╗    ███████╗███████╗██████╗ ██╗   ║
║   ██╔════╝██╔═══██╗██╔════╝    ██╔════╝██╔════╝██╔══██╗██║   ║
║   ███████╗██║   ██║██║         ███████╗█████╗  ██████╔╝██║   ║
║   ╚════██║██║   ██║██║         ╚════██║██╔══╝  ██╔══██╗╚═╝   ║
║   ███████║╚██████╔╝╚██████╗    ███████║███████╗██║  ██║██╗   ║
║   ╚══════╝ ╚═════╝  ╚═════╝    ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝   ║
╚═══════════════════════════════════════════════════════════════╝
```

## 📋 Table of Contents

- [Features](#-features)
- [Quick Start](#-quick-start)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [API Documentation](#-api-documentation)
- [Discord Integration](#-discord-integration)
- [Security Monitoring](#-security-monitoring)
- [Docker Deployment](#-docker-deployment)
- [Contributing](#-contributing)
- [License](#-license)

## ✨ Features

### 🖥️ System Monitoring
- **CPU Monitoring** - Real-time CPU usage, load average, and temperature tracking
- **Memory Monitoring** - RAM and swap usage with configurable thresholds
- **Disk Monitoring** - Storage usage for all mounted filesystems
- **Network Monitoring** - Bandwidth, packets, and error tracking per interface
- **Process Monitoring** - Running processes count and states

### 🔒 Security Monitoring
- **Authentication Monitoring** - Track SSH logins, sudo usage, and failed attempts
- **Brute Force Detection** - Automatic detection of multiple failed login attempts
- **File Integrity Monitoring** - Watch critical system files for changes
- **Suspicious Activity Detection** - Identify potential distributed attacks

### 🔔 Alert System
- **Discord Webhooks** - Beautiful embedded alerts sent to Discord
- **Multiple Severity Levels** - Info, Warning, Critical, Emergency
- **Rate Limiting** - Prevent alert spam with configurable cooldowns
- **Separate Channels** - Route different severity alerts to different webhooks

### 🌐 REST API
- **Full CRUD for Alerts** - Create, read, update, delete alerts
- **Real-time Metrics** - Current system statistics
- **Security Reports** - Comprehensive security analysis
- **Health Checks** - Kubernetes-ready liveness and readiness probes

### 📊 Logging
- **Structured Logging** - Winston-based with multiple transports
- **Log Rotation** - Automatic daily rotation with size limits
- **Security Logs** - Dedicated security event logging

## 🚀 Quick Start

### Prerequisites
- Node.js >= 18.0.0
- npm or yarn
- Discord webhook URL

### 1. Clone and Install

```bash
git clone https://github.com/martinleonardcyber-ops/Soc-server.git
cd Soc-server
npm install
```

### 2. Configure

```bash
cp .env.example .env
# Edit .env with your Discord webhook URL
```

### 3. Run

```bash
# Development
npm run dev

# Production
npm run build
npm start
```

## 📦 Installation

### From Source

```bash
# Clone the repository
git clone https://github.com/martinleonardcyber-ops/Soc-server.git
cd Soc-server

# Install dependencies
npm install

# Build the project
npm run build

# Start the server
npm start
```

### Using Docker

```bash
# Build and run with Docker Compose
docker-compose up -d

# Or build manually
docker build -t soc-server .
docker run -d -p 3000:3000 --env-file .env soc-server
```

## ⚙️ Configuration

Create a `.env` file in the project root:

```env
# Discord Configuration (Required)
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN
DISCORD_USERNAME=SOC Server

# Optional: Separate webhooks for different severity levels
DISCORD_WEBHOOK_CRITICAL=
DISCORD_WEBHOOK_WARNING=
DISCORD_WEBHOOK_INFO=

# API Configuration
API_PORT=3000
API_KEY=your-secure-api-key

# Monitoring Thresholds
CPU_THRESHOLD_WARNING=70
CPU_THRESHOLD_CRITICAL=90
MEMORY_THRESHOLD_WARNING=75
MEMORY_THRESHOLD_CRITICAL=90
DISK_THRESHOLD_WARNING=80
DISK_THRESHOLD_CRITICAL=95

# Monitoring Interval (milliseconds)
MONITOR_INTERVAL=60000

# Security Monitoring
SECURITY_AUTH_MONITOR=true
SECURITY_FILE_MONITOR=true
FILE_WATCH_PATHS=/etc/passwd,/etc/shadow,/etc/sudoers
FAILED_LOGIN_THRESHOLD=5
FAILED_LOGIN_WINDOW=300

# Logging
LOG_LEVEL=info
LOG_DIR=./logs
```

See [`.env.example`](.env.example) for all available options.

## 📖 API Documentation

### Base URL
```
http://localhost:3000
```

### Authentication
Include your API key in the header:
```
X-API-Key: your-api-key
```

### Endpoints

#### Health Check
```http
GET /health
```

Returns server health status.

#### Get System Metrics
```http
GET /api/metrics
```

Returns current CPU, memory, disk, and network metrics.

#### Get All Alerts
```http
GET /api/alerts?severity=warning&limit=50
```

Query parameters:
- `severity` - Filter by severity (info, warning, critical, emergency)
- `category` - Filter by category (system, security, network, application)
- `status` - Filter by status (new, acknowledged, resolved)
- `limit` - Max results (default: 100)
- `offset` - Pagination offset

#### Create Alert
```http
POST /api/alerts
Content-Type: application/json

{
  "severity": "warning",
  "category": "custom",
  "title": "Custom Alert",
  "description": "Description of the alert",
  "metadata": { "key": "value" }
}
```

#### Acknowledge Alert
```http
PATCH /api/alerts/:id/acknowledge
Content-Type: application/json

{
  "acknowledgedBy": "admin"
}
```

#### Security Events
```http
GET /api/security/auth          # Authentication events
GET /api/security/files         # File change events
GET /api/security/suspicious    # Suspicious activities
GET /api/security/report        # Full security report
```

#### Test Discord Webhook
```http
POST /api/webhook/test
```

### API Documentation
Visit `/api-docs` for OpenAPI specification.

## 🎮 Discord Integration

### Setting Up Webhooks

1. Open your Discord server
2. Go to **Server Settings** → **Integrations** → **Webhooks**
3. Click **New Webhook**
4. Name it (e.g., "SOC Alerts")
5. Choose the channel for alerts
6. Copy the **Webhook URL**
7. Paste it in your `.env` file

### Alert Examples

#### System Alert
![System Alert](https://i.imgur.com/example1.png)

When CPU usage exceeds threshold:
```
🚨 🖥️ Critical CPU Usage
CPU usage has reached 95.2%, exceeding the critical threshold of 90%

📊 Severity: CRITICAL
📁 Category: System
🖥️ Hostname: server-01
📍 Source: system
```

#### Security Alert
```
🔥 🔒 Suspicious Activity Detected
Multiple failed login attempts detected from 192.168.1.100

🔍 Type: brute_force_attempt
📊 Severity: CRITICAL
📋 Evidence:
  failed_attempts: 15
  window_seconds: 300
  username: root
```

### Mentions

Configure mentions for critical alerts:
```env
DISCORD_MENTION_ROLE_ID=1234567890
DISCORD_MENTION_USER_ID=0987654321
```

## 🔐 Security Monitoring

### Authentication Monitoring

Monitors `/var/log/auth.log` for:
- SSH login attempts (success/failure)
- sudo usage
- Invalid user attempts
- Connection closed during authentication

### Brute Force Detection

Automatically detects when a single IP exceeds the failed login threshold:
```env
FAILED_LOGIN_THRESHOLD=5    # Number of failures
FAILED_LOGIN_WINDOW=300     # Time window in seconds
```

### File Integrity Monitoring

Watches critical files for changes:
```env
FILE_WATCH_PATHS=/etc/passwd,/etc/shadow,/etc/sudoers,/etc/ssh/sshd_config
```

### Custom Security Events

Log custom security events via API:
```http
POST /api/security/event
Content-Type: application/json

{
  "type": "custom_event",
  "description": "Suspicious activity detected",
  "severity": "warning",
  "metadata": { "source": "firewall" }
}
```

## 🐳 Docker Deployment

### Using Docker Compose (Recommended)

```yaml
# docker-compose.yml is included in the repository
docker-compose up -d
```

### Environment Variables

Pass environment variables:
```bash
docker run -d \
  -p 3000:3000 \
  -e DISCORD_WEBHOOK_URL="your-webhook-url" \
  -e API_KEY="your-api-key" \
  -v /var/log/auth.log:/var/log/auth.log:ro \
  soc-server
```

### Volumes

Mount required volumes for security monitoring:
```yaml
volumes:
  - /var/log/auth.log:/var/log/auth.log:ro
  - /etc/passwd:/etc/passwd:ro
  - /etc/shadow:/etc/shadow:ro
```

## 📁 Project Structure

```
soc-server/
├── src/
│   ├── api/
│   │   ├── middleware/     # Auth, rate limiting
│   │   ├── routes/         # API endpoints
│   │   └── server.ts       # Express server
│   ├── config/             # Configuration
│   ├── monitors/
│   │   ├── base.ts         # Base monitor class
│   │   ├── system.ts       # System metrics
│   │   └── security.ts     # Security events
│   ├── services/
│   │   ├── discord.ts      # Discord webhooks
│   │   └── alertManager.ts # Alert management
│   ├── types/              # TypeScript types
│   ├── utils/              # Logger, helpers
│   └── index.ts            # Entry point
├── tests/                  # Test files
├── .env.example            # Environment template
├── docker-compose.yml      # Docker configuration
├── Dockerfile              # Container build
├── package.json
└── tsconfig.json
```

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

## 🛠️ Development

```bash
# Start in development mode with hot reload
npm run dev

# Or with nodemon
npm run dev:watch

# Lint code
npm run lint

# Format code
npm run format
```

## 📈 Roadmap

- [ ] Web dashboard
- [ ] Email notifications
- [ ] Slack integration
- [ ] Database persistence
- [ ] Alert correlation
- [ ] Machine learning anomaly detection
- [ ] Prometheus metrics export
- [ ] Grafana dashboard templates

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

### Guidelines

- Follow the existing code style
- Add tests for new features
- Update documentation as needed
- Keep commits atomic and well-described

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [systeminformation](https://github.com/sebhildebrandt/systeminformation) - System metrics
- [Winston](https://github.com/winstonjs/winston) - Logging
- [chokidar](https://github.com/paulmillr/chokidar) - File watching
- [Express](https://expressjs.com/) - Web framework

## 📞 Support

- **Issues**: [GitHub Issues](https://github.com/martinleonardcyber-ops/Soc-server/issues)
- **Discussions**: [GitHub Discussions](https://github.com/martinleonardcyber-ops/Soc-server/discussions)

---

Made with ❤️ for the cybersecurity community
