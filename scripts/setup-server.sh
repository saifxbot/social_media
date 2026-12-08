#!/bin/bash

# Amanah - Initial Server Setup Script
# Run this ONCE on a fresh Ubuntu server

set -e  # Exit on any error

echo "======================================"
echo "   Amanah Server Setup Script"
echo "======================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
   echo -e "${RED}Please do not run as root${NC}"
   exit 1
fi

echo -e "${GREEN}[1/10] Updating system packages...${NC}"
sudo apt update && sudo apt upgrade -y

echo -e "${GREEN}[2/10] Installing essential tools...${NC}"
sudo apt install -y curl wget git build-essential python3 python3-venv python3-pip

echo -e "${GREEN}[3/10] Installing Node.js 22 LTS...${NC}"
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
echo "Node version: $(node --version)"
echo "NPM version: $(npm --version)"

echo -e "${GREEN}[4/10] Installing PostgreSQL...${NC}"
sudo apt install -y postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql

echo -e "${GREEN}[5/10] Installing Docker...${NC}"
sudo apt install -y docker.io
sudo systemctl start docker
sudo systemctl enable docker
sudo usermod -aG docker $USER

echo -e "${GREEN}[6/10] Installing FFmpeg...${NC}"
sudo apt install -y ffmpeg

echo -e "${GREEN}[7/10] Installing PM2...${NC}"
sudo npm install -g pm2

echo -e "${GREEN}[8/10] Installing Nginx...${NC}"
sudo apt install -y nginx
sudo systemctl enable nginx

echo -e "${GREEN}[9/10] Setting up PostgreSQL database...${NC}"
read -p "Enter database password for amanah_user: " DB_PASSWORD

sudo -u postgres psql <<EOF
CREATE DATABASE amanah_db;
CREATE USER amanah_user WITH PASSWORD '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON DATABASE amanah_db TO amanah_user;
\c amanah_db
GRANT ALL ON SCHEMA public TO amanah_user;
EOF

echo ""
echo -e "${GREEN}[10/10] Creating environment file template...${NC}"
cat > ~/.amanah_db_credentials <<EOF
DATABASE_URL="postgresql://amanah_user:$DB_PASSWORD@localhost:5432/amanah_db"
EOF

echo ""
echo -e "${GREEN}✓ Server setup complete!${NC}"
echo ""
echo -e "${YELLOW}IMPORTANT NEXT STEPS:${NC}"
echo "1. Log out and log back in for Docker group changes to take effect"
echo "2. Your database credentials are saved in: ~/.amanah_db_credentials"
echo "3. Clone your repository and run the deployment script"
echo ""
echo "Commands to run next:"
echo "  exit"
echo "  ssh back into server"
echo "  git clone <your-repo-url>"
echo "  cd amanah"
echo "  chmod +x scripts/*.sh"
echo "  ./scripts/deploy.sh"
echo ""
