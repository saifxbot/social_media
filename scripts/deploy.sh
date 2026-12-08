#!/bin/bash

# Amanah - Automated Deployment Script
# Prerequisites: Run setup-server.sh first and configure .env files

set -e  # Exit on any error

echo "======================================"
echo "   Amanah Deployment Script"
echo "======================================"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Get the directory where the script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

# Check if .env files exist
echo -e "${YELLOW}Checking environment files...${NC}"

if [ ! -f ".env" ]; then
    echo -e "${RED}Error: .env file not found!${NC}"
    echo "Please create .env file with database configuration"
    exit 1
fi

if [ ! -f ".env.local" ]; then
    echo -e "${RED}Error: .env.local file not found!${NC}"
    echo "Please create .env.local file with application configuration"
    exit 1
fi

echo -e "${GREEN}✓ Environment files found${NC}"
echo ""

# Start infrastructure services
echo -e "${GREEN}[1/8] Starting Redis container...${NC}"

if docker ps -a | grep -q amanah-queue-redis; then
    docker start amanah-queue-redis 2>/dev/null || docker rm amanah-queue-redis
fi

if ! docker ps | grep -q amanah-queue-redis; then
    docker run -d \
        --name amanah-queue-redis \
        --restart unless-stopped \
        -p 6380:6379 \
        redis:latest

    echo "Redis started on port 6380"
else
    echo "Redis already running"
fi

echo ""
echo -e "${GREEN}[2/8] Starting Qdrant container...${NC}"

if docker ps -a | grep -q qdrant; then
    docker start qdrant 2>/dev/null || docker rm qdrant
fi

if ! docker ps | grep -q qdrant; then
    docker run -d \
        --name qdrant \
        --restart unless-stopped \
        -p 6333:6333 \
        -p 6334:6334 \
        -v ~/.qdrant/storage:/qdrant/storage \
        qdrant/qdrant:latest

    echo "Qdrant started on ports 6333, 6334"
else
    echo "Qdrant already running"
fi

echo ""
echo -e "${GREEN}[3/8] Installing dependencies...${NC}"

npm install

if [ -f "services/moderation/requirements.txt" ]; then
    echo -e "${GREEN}Setting up Python moderation environment (.venv-moderation)...${NC}"
    if [ ! -d ".venv-moderation" ]; then
        python3 -m venv .venv-moderation
    fi
    .venv-moderation/bin/pip install --upgrade pip
    .venv-moderation/bin/pip install -r services/moderation/requirements.txt --prefer-binary

    echo -e "${GREEN}Ensuring Najaf moderation model is downloaded...${NC}"
    .venv-moderation/bin/python services/moderation/download_model.py
fi

# Video modesty blur (server-side). Distinct from text .venv-moderation above.
if [ -f "services/moderation/setup_env.sh" ]; then
    echo -e "${GREEN}Setting up video modesty environment (.venv-yolo)...${NC}"
    if ! bash services/moderation/setup_env.sh; then
        echo -e "${YELLOW}Warning: modesty setup failed — permanent server blur disabled until fixed.${NC}"
    fi
    if [ ! -f "public/models/yolo11n/model.onnx" ]; then
        echo -e "${YELLOW}Warning: missing public/models/yolo11n/model.onnx — server video blur will no-op.${NC}"
    fi
fi

echo ""
echo -e "${GREEN}[4/8] Running database migrations...${NC}"

npm run prisma:deploy

echo ""
echo -e "${GREEN}[5/8] Building Next.js application...${NC}"

npm run build

echo ""
echo -e "${GREEN}[6/8] Starting application processes with PM2...${NC}"

# Cleanup only main application processes.
# Scheduled analytics jobs are intentionally left untouched.
pm2 delete \
    amanah-worker \
    amanah-dev \
    amanah-app \
    amanah-moderation-service \
    2>/dev/null || true

# Start main application services.
pm2 start ecosystem.config.js --only \
amanah-dev,amanah-worker,amanah-moderation-service

echo ""
echo -e "${GREEN}[7/8] Ensuring scheduled analytics jobs are registered...${NC}"

# Cron schedules are defined in ecosystem.config.js:
#
# aggregate-video-analytics    -> 02:00 daily
# aggregate-user-metrics       -> 03:00 daily
# aggregate-retention-metrics  -> 03:30 daily
# aggregate-ad-metrics         -> 04:00 daily
#
# Existing jobs are not restarted here because restarting them
# would execute the aggregation immediately.
# Missing jobs are registered once.

for job in \
    aggregate-video-analytics \
    aggregate-user-metrics \
    aggregate-retention-metrics \
    aggregate-ad-metrics
do
    if pm2 describe "$job" >/dev/null 2>&1; then
        echo "Analytics job already registered: $job"
    else
        echo "Registering missing analytics job: $job"
        pm2 start ecosystem.config.js --only "$job"
    fi
done

echo ""
echo -e "${GREEN}[8/8] Saving PM2 configuration...${NC}"

pm2 save

# Setup PM2 startup only if not already configured.
if ! systemctl is-enabled "pm2-$USER" >/dev/null 2>&1; then
    echo ""
    echo -e "${YELLOW}Configuring PM2 to start on boot...${NC}"

    pm2 startup systemd -u "$USER" --hp "$HOME" | tail -n 1 | sudo bash

    echo "PM2 startup configured"
fi

echo ""
echo -e "${GREEN}======================================"
echo "   Deployment Complete! ✓"
echo "======================================${NC}"
echo ""

echo "Application Status:"
pm2 status

echo ""
echo "Access your application:"
echo "  Local: http://localhost:3002"
echo "  Public: http://$(curl -s ifconfig.me):3002"

echo ""
echo "Useful commands:"
echo "  pm2 logs amanah-dev                     - View app logs"
echo "  pm2 logs amanah-worker                  - View worker logs"
echo "  pm2 logs aggregate-retention-metrics    - View retention aggregation logs"
echo "  pm2 logs aggregate-user-metrics         - View user metrics aggregation logs"
echo "  pm2 status                              - Check process status"
echo "  pm2 restart amanah-dev amanah-worker    - Restart main application processes"

echo ""
echo "To configure Nginx reverse proxy, run:"
echo "  sudo ./scripts/setup-nginx.sh"

echo ""
