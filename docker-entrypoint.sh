#! /bin/sh
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

redis-server /etc/redis/redis.conf --daemonize yes & 
npx http-server /file-server -p 8081 --silent >/dev/null 2>&1 &
node /app/index.js 2>&1
