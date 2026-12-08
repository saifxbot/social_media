#!/bin/bash

# Amanah - Update/Redeploy Script
# Run this to deploy updates from git

set -e

echo "======================================"
echo "   Amanah Update Script"
echo "======================================"
echo ""

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

echo -e "${GREEN}[1/7] Pulling latest code from git...${NC}"

git fetch origin
git rm --cached package-lock.json 2>/dev/null || true
rm -f package-lock.json
git checkout -f "$(git branch --show-current)"
# DEPLOY_SHA is set by the CI deploy: deploy exactly the commit Branch Guard approved,
# not whatever happens to be on the branch right now.
git reset --hard "${DEPLOY_SHA:-origin/$(git branch --show-current)}"

echo ""
echo -e "${GREEN}[2/7] Installing/updating dependencies...${NC}"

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

# Video modesty blur (server-side, used by runVideoPipeline / video worker).
# Fail-open at runtime if this step fails — upload still works with feed overlay.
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
echo -e "${GREEN}[3/7] Running database migrations...${NC}"

npm run prisma:deploy

echo ""
echo -e "${GREEN}[4/7] Freeing memory and stopping processes...${NC}"

pm2 stop amanah-dev amanah-worker amanah-moderation-service 2>/dev/null || true
docker stop metabase kafka-ui 2>/dev/null || true
sync && echo 3 > /proc/sys/vm/drop_caches 2>/dev/null || true

echo ""
echo -e "${GREEN}[5/7] Cleaning previous build...${NC}"

rm -rf .next || true

echo ""
echo -e "${GREEN}[6/7] Building application...${NC}"
echo -e "${YELLOW}Available memory: $(free -h | awk '/^Mem:/ {print $7}')${NC}"

npm run build

echo -e "${YELLOW}Restoring stopped background services...${NC}"
docker start metabase kafka-ui 2>/dev/null || true

echo ""
echo -e "${GREEN}[7/7] Restoring PM2 processes and scheduled analytics jobs...${NC}"

# Restore main application processes.
pm2 start ecosystem.config.js --only \
amanah-dev,amanah-worker,amanah-moderation-service

# Ensure scheduled analytics jobs are registered.
# Existing jobs are not restarted here because restarting them
# would execute the aggregation immediately.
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

pm2 save

echo ""
echo -e "${GREEN}======================================"
echo "   Update Complete! ✓"
echo "======================================${NC}"
echo ""

pm2 status

echo ""
