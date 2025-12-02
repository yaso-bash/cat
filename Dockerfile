FROM  node:18-alpine AS final
RUN apk update && apk add redis && rm -f /var/cache/apk/* 
WORKDIR /app

COPY ./src/package*.json .
RUN npm ci
COPY ./src ./

WORKDIR /file-server
COPY ./index.html ./index.html
RUN npm i -g http-server

COPY ./redis.conf /etc/redis/redis.conf

FROM pwn.red/jail
COPY --from=final / /srv
COPY docker-entrypoint.sh /srv/app/run
COPY jail-entrypoint.sh /jail-entrypoint.sh
COPY nsjail.cfg /chal_config.cfg
RUN chmod +x /srv/app/run /jail-entrypoint.sh && chmod 777 /srv/ && chmod 777 /srv/file-server/  && chmod 777 /srv/app/
ENV JAIL_PIDS=0 JAIL_CPU=0 JAIL_MEM=0 JAIL_TIME=0 JAIL_TMP_SIZE=100M JAIL_DEV=null,zero,urandom
ENTRYPOINT ["/jail-entrypoint.sh"]
