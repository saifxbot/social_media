# Amanah Deployment Scripts

This directory contains automated deployment scripts for the Amanah application.

## Scripts Overview

### 1. `setup-server.sh` - Initial Server Setup

Run this **ONCE** on a fresh Ubuntu 22.04 server to install all prerequisites.

**Installs:**

- Node.js 22 LTS
- PostgreSQL
- Docker
- FFmpeg
- PM2
- Nginx

**Usage:**

```bash
chmod +x scripts/setup-server.sh
./scripts/setup-server.sh
```

**Note:** You must log out and log back in after running this script for Docker permissions to take effect.

---

### 2. `deploy.sh` - Main Deployment Script

Deploys the Amanah application after you've configured environment files.

**Prerequisites:**

- Run `setup-server.sh` first
- Create and populate `.env` file
- Create and populate `.env.local` file

**What it does:**

1. Validates environment files exist
2. Starts Redis container (port 6380)
3. Starts Qdrant container (ports 6333, 6334)
4. Installs npm dependencies
5. Runs database migrations
6. Builds Next.js application
7. Starts worker process with PM2
8. Starts Next.js app with PM2
9. Configures PM2 to auto-start on boot

**Usage:**

```bash
# First time setup
cp .env.example .env
cp .env.local.example .env.local

# Edit with your credentials
nano .env
nano .env.local

# Deploy
chmod +x scripts/deploy.sh
./scripts/deploy.sh
```

---

### 3. `update.sh` - Update/Redeploy Script

Use this to deploy code updates from git.

**What it does:**

1. Pulls latest code from git
2. Updates dependencies
3. Runs new database migrations
4. Rebuilds application
5. Restarts all PM2 processes

**Usage:**

```bash
chmod +x scripts/update.sh
./scripts/update.sh
```

---

### 4. `setup-nginx.sh` - Nginx Reverse Proxy Setup

Configures Nginx as a reverse proxy with optional SSL.

**What it does:**

1. Creates Nginx configuration
2. Enables the site
3. Restarts Nginx
4. Optionally installs SSL certificate with Let's Encrypt

**Usage:**

```bash
chmod +x scripts/setup-nginx.sh
sudo ./scripts/setup-nginx.sh
```

**You'll be prompted for:**

- Your domain name or EC2 IP
- Whether to install SSL certificate

---

### 5. `health-check.sh` - System Health Check

Checks the status of all services and displays system information.

**What it checks:**

- System services (PostgreSQL, Nginx, Docker)
- Docker containers (Redis, Qdrant)
- Port availability
- PM2 processes
- Disk and memory usage
- Recent application logs

**Usage:**

```bash
chmod +x scripts/health-check.sh
./scripts/health-check.sh
```

---

## Complete Deployment Workflow

### First-Time Deployment:

```bash
# 1. SSH into your EC2 server
ssh -i your-key.pem ubuntu@your-ec2-ip

# 2. Clone repository
git clone https://github.com/your-username/amanah.git
cd amanah

# 3. Make scripts executable
chmod +x scripts/*.sh

# 4. Run initial server setup
./scripts/setup-server.sh

# 5. Log out and back in
exit
ssh -i your-key.pem ubuntu@your-ec2-ip

# 6. Configure environment files
cd amanah
cp .env.example .env
cp .env.local.example .env.local
nano .env        # Add your database credentials
nano .env.local  # Add your app configuration

# 7. Deploy application
./scripts/deploy.sh

# 8. (Optional) Setup Nginx reverse proxy
sudo ./scripts/setup-nginx.sh

# 9. Check health
./scripts/health-check.sh
```

### Deploying Updates:

```bash
cd ~/amanah
./scripts/update.sh
```

### Checking System Health:

```bash
cd ~/amanah
./scripts/health-check.sh
```

---

## Environment Variables Required

### `.env` file:

```env
DATABASE_URL="postgresql://amanah_user:password@localhost:5432/amanah_db"
REDIS_QUEUE_URL="redis://localhost:6380"
QDRANT_URL="http://localhost:6333"
```

### `.env.local` file:

```env
URL="https://your-domain.com"
AUTH_URL="https://your-domain.com"
AUTH_SECRET="generate-with-openssl-rand-base64-32"

AUTH_GITHUB_ID="your_github_client_id"
AUTH_GITHUB_SECRET="your_github_client_secret"
AUTH_GOOGLE_ID="your_google_client_id"
AUTH_GOOGLE_SECRET="your_google_client_secret"
AUTH_FACEBOOK_ID="your_facebook_app_id"
AUTH_FACEBOOK_SECRET="your_facebook_app_secret"

AWS_REGION="us-east-1"
SES_ACCESS_KEY_ID="your_aws_access_key"
SES_SECRET_ACCESS_KEY="your_aws_secret_key"

OPENROUTER_API_KEY="your_openrouter_api_key"



BUNNY_STORAGE_ZONE="your_storage_zone_name"  #This is storage zone: username in FTP and API access section
BUNNY_API_KEY="your_bunny_api_key"
BUNNY_CDN_BASE="https://your-zone-name.b-cdn.net" #From API section there CDN hostname
```

---

## Useful PM2 Commands

```bash
pm2 status                 # Show all processes
pm2 logs                   # View all logs
pm2 logs amanah-app        # View app logs only
pm2 logs amanah-worker     # View worker logs only
pm2 restart all            # Restart all processes
pm2 restart amanah-app     # Restart app only
pm2 stop all               # Stop all processes
pm2 delete all             # Remove all processes
pm2 monit                  # Monitor CPU/Memory usage
```

---

## Troubleshooting

### Port conflicts:

```bash
# Check what's using a port
sudo lsof -i :3002

# Kill process on port
sudo kill -9 <PID>
```

### Docker permission errors:

```bash
# After running setup-server.sh, you MUST log out and back in
exit
ssh -i your-key.pem ubuntu@your-ec2-ip
```

### Database connection issues:

```bash
# Check PostgreSQL is running
sudo systemctl status postgresql

# Check credentials in .env match what you set
cat .env | grep DATABASE_URL
```

### View detailed logs:

```bash
# Application logs
pm2 logs amanah-app --lines 100

# Worker logs
pm2 logs amanah-worker --lines 100

# Docker logs
docker logs amanah-queue-redis
docker logs qdrant

# Nginx logs
sudo tail -f /var/log/nginx/error.log
```

---

## Security Notes

1. Never commit `.env` or `.env.local` files to git
2. Use strong passwords for database
3. Keep your server updated: `sudo apt update && sudo apt upgrade -y`
4. Setup firewall with UFW (already done in setup-server.sh)
5. Use SSL certificates in production (setup-nginx.sh can do this)
6. Regularly backup your database

---

For more information, see the main [README.md](../README.md) in the project root.
