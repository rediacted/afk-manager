#!/usr/bin/env bash
# Bootstraps the AFK Manager runner on an Oracle Cloud Always Free Ubuntu VM.
# Run by deploy/oracle/cloud-init.yaml, or manually as root after cloning the repo.
set -euo pipefail

REPO_DIR="${AFK_REPO_DIR:-/opt/afk-manager/repo}"
cd "$REPO_DIR"
exec > >(tee -a /var/log/afk-start.log) 2>&1

# Open HTTP and HTTPS inside the VM. Ports 80 and 443 must also be open
# in the OCI VCN security list (or network security group).
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
fi
iptables -I INPUT 1 -p tcp --dport 80 -j ACCEPT || true
iptables -I INPUT 1 -p tcp --dport 443 -j ACCEPT || true
mkdir -p /etc/iptables
iptables-save > /etc/iptables/rules.v4 || true

# Swap helps the dependency install finish on a 1 GB free VM.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q "^/swapfile " /etc/fstab || echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

# Use the latest public code (keeps an existing .env, which is gitignored).
if [ -d .git ]; then
  git pull --ff-only
fi

PUBLIC_IP="$(curl -fsS -4 https://api.ipify.org || curl -fsS -4 https://ifconfig.me/ip)"
RUNNER_HOSTNAME="${PUBLIC_IP}.sslip.io"

umask 077
{
  echo "NODE_ENV=production"
  echo "AFK_ALLOW_LOCAL_AUTH=0"
  echo "DATA_DIR=/app/data"
  echo "ALLOWED_ORIGINS=https://rediacted.github.io"
  echo "AFK_SECRET=$(openssl rand -hex 32)"
  echo "RUNNER_HOSTNAME=${RUNNER_HOSTNAME}"
} > .env
echo "https://${RUNNER_HOSTNAME}" > /opt/afk-manager/runner-url.txt

docker compose --env-file .env -f deploy/oracle/compose.yaml up -d --build
echo "AFK Manager is starting at https://${RUNNER_HOSTNAME}"
