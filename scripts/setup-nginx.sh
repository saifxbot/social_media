#!/bin/bash

# Amanah - Nginx Reverse Proxy Setup Script

set -e

echo "======================================"
echo "   Nginx Configuration Script"
echo "======================================"
echo ""

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Ask for domain name
read -p "Enter your domain name (or EC2 IP address): " DOMAIN

echo ""
echo -e "${GREEN}Creating Nginx configuration...${NC}"

sudo tee /etc/nginx/sites-available/amanah > /dev/null <<EOF
server {
    listen 80;
    server_name $DOMAIN;

    client_max_body_size 100M;

    # Socket.io real-time websocket & polling endpoint
    location /socket.io/ {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;

        proxy_connect_timeout 86400s;
        proxy_send_timeout 86400s;
        proxy_read_timeout 86400s;
    }

    location / {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        
        proxy_connect_timeout 600s;
        proxy_send_timeout 600s;
        proxy_read_timeout 600s;
    }
}
EOF

echo -e "${GREEN}Enabling site...${NC}"
sudo ln -sf /etc/nginx/sites-available/amanah /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

echo -e "${GREEN}Testing Nginx configuration...${NC}"
sudo nginx -t

echo -e "${GREEN}Restarting Nginx...${NC}"
sudo systemctl restart nginx

echo ""
echo -e "${GREEN}Nginx configured successfully!${NC}"
echo "Your app is now accessible at: http://$DOMAIN"
echo ""

# Ask if user wants SSL
read -p "Do you want to set up SSL certificate with Let's Encrypt? (y/n) " -n 1 -r
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Installing Certbot...${NC}"
    sudo apt install -y certbot python3-certbot-nginx
    
    echo -e "${GREEN}Setting up SSL certificate...${NC}"
    sudo certbot --nginx -d $DOMAIN
    
    echo ""
    echo -e "${GREEN}SSL configured successfully!${NC}"
    echo "Your app is now accessible at: https://$DOMAIN"
fi

echo ""
echo "Done!"
