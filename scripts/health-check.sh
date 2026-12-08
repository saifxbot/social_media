#!/bin/bash

# Amanah - Health Check Script

echo "======================================"
echo "   Amanah Health Check"
echo "======================================"
echo ""

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

check_service() {
    if systemctl is-active --quiet $1; then
        echo -e "${GREEN}✓${NC} $1 is running"
    else
        echo -e "${RED}✗${NC} $1 is NOT running"
    fi
}

check_docker() {
    if docker ps | grep -q $1; then
        echo -e "${GREEN}✓${NC} Docker container '$1' is running"
    else
        echo -e "${RED}✗${NC} Docker container '$1' is NOT running"
    fi
}

check_port() {
    if nc -z localhost $1 2>/dev/null; then
        echo -e "${GREEN}✓${NC} Port $1 is open"
    else
        echo -e "${RED}✗${NC} Port $1 is NOT open"
    fi
}

echo "System Services:"
check_service postgresql
check_service nginx
check_service docker

echo ""
echo "Docker Containers:"
check_docker amanah-queue-redis
check_docker qdrant

echo ""
echo "Ports:"
check_port 5432  # PostgreSQL
check_port 6380  # Redis
check_port 6333  # Qdrant
check_port 3002  # Next.js
check_port 80    # Nginx HTTP
check_port 443   # Nginx HTTPS (if configured)

echo ""
echo "PM2 Processes:"
pm2 status

echo ""
echo "Disk Usage:"
df -h / | tail -1

echo ""
echo "Memory Usage:"
free -h

echo ""
echo "Recent Application Logs:"
echo "------------------------"
pm2 logs amanah-app --lines 10 --nostream 2>/dev/null || echo "No logs available"

echo ""
