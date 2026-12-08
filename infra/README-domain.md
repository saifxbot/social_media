For google oauth login on dev we are using account: amanahdeen1@gmail.com
Internet → Nginx :443 (HTTPS) → localhost:3002 (your Node app)

Domain: https://amanah-dev.duckdns.org
Port 80 proxied to 443 via nginx and certbox is installed.

sudo ufw allow 80
sudo ufw allow 443

sudo apt install nginx certbot python3-certbot-nginx -y
sudo nano /etc/nginx/sites-available/amanah-dev

Proxy file:
server {
listen 80;
server_name amanah-dev.duckdns.org;

    location / {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache_bypass $http_upgrade;
    }

}

# Enable Nginx Proxy

sudo ln -s /etc/nginx/sites-available/amanah-dev /etc/nginx/sites-enabled/
sudo nginx -t # verify config is valid
sudo systemctl restart nginx

# Get SSL certificate from certbox with email: amanahdeen1@gmail.com

sudo certbot --nginx -d amanah-dev.duckdns.org
