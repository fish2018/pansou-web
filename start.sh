#!/bin/bash
set -euo pipefail

export PANSOU_PORT=${PANSOU_PORT:-8888}
export PORT="$PANSOU_PORT"
export PANSOU_HOST=${PANSOU_HOST:-127.0.0.1}
export CACHE_PATH=${CACHE_PATH:-/app/data/cache}
export HTTP_LISTEN_BACKLOG=${HTTP_LISTEN_BACKLOG:-8192}
export NGINX_WORKER_PROCESSES=${NGINX_WORKER_PROCESSES:-auto}
export NGINX_WORKER_CONNECTIONS=${NGINX_WORKER_CONNECTIONS:-32768}
export NGINX_UPSTREAM_KEEPALIVE=${NGINX_UPSTREAM_KEEPALIVE:-128}
DOMAIN=${DOMAIN:-localhost}
HEALTH_CHECK_INTERVAL=${HEALTH_CHECK_INTERVAL:-30}
export HEALTH_CHECK_TIMEOUT=${HEALTH_CHECK_TIMEOUT:-5}
HEALTH_CHECK_RETRIES=${HEALTH_CHECK_RETRIES:-3}

# nproc 反映 CPU 亲和性，但部分版本会忽略容器的 CPU 时间配额。
# 每个 worker 都要分配连接表，在共享大主机上限制自动启动的进程数。
if [[ $NGINX_WORKER_PROCESSES == auto ]]; then
    workers=$(nproc)
    quota=max
    if [[ -r /sys/fs/cgroup/cpu.max ]]; then
        read -r quota period < /sys/fs/cgroup/cpu.max
    elif [[ -r /sys/fs/cgroup/cpu/cpu.cfs_quota_us ]]; then
        quota=$(< /sys/fs/cgroup/cpu/cpu.cfs_quota_us)
        period=$(< /sys/fs/cgroup/cpu/cpu.cfs_period_us)
    fi
    if [[ $quota =~ ^[1-9][0-9]*$ ]] && (( period > 0 )); then
        quota_workers=$(( (quota + period - 1) / period ))
        workers=$(( workers < quota_workers ? workers : quota_workers ))
    fi
    NGINX_WORKER_PROCESSES=$(( workers < 8 ? workers : 8 ))
fi

for name in NGINX_WORKER_PROCESSES NGINX_WORKER_CONNECTIONS NGINX_UPSTREAM_KEEPALIVE HTTP_LISTEN_BACKLOG HEALTH_CHECK_RETRIES; do
    if [[ ! ${!name} =~ ^[1-9][0-9]*$ ]]; then
        echo "$name 必须为正整数" >&2
        exit 1
    fi
done
for name in HEALTH_CHECK_INTERVAL HEALTH_CHECK_TIMEOUT; do
    if [[ ! ${!name} =~ ^[0-9]+([.][0-9]+)?$ || ${!name} != *[1-9]* ]]; then
        echo "$name 必须为正数（秒）" >&2
        exit 1
    fi
done

# 部分 Docker 版本的软限制只有 1024。仅在硬限制允许的范围内提高。
soft_limit=$(ulimit -Sn)
if [[ $soft_limit != unlimited ]] && (( soft_limit < 65536 )); then
    limit=$(ulimit -Hn)
    if [[ $limit == unlimited ]] || (( limit > 65536 )); then
        limit=65536
    fi
    ulimit -Sn "$limit"
    if (( limit < 65536 )); then
        echo "当前 nofile 硬上限为 $limit，高并发部署建议指定 --ulimit nofile=65536:65536" >&2
    fi
fi

cd /app
mkdir -p "$CACHE_PATH" /app/data/ssl

# 默认交给 Docker 轮转。显式指定 LOG_PATH 时兼容原有卷内日志目录。
if [[ -n ${LOG_PATH:-} ]]; then
    [[ $LOG_PATH == /* ]] || LOG_PATH="$PWD/$LOG_PATH"
    mkdir -p "$LOG_PATH/backend" "$LOG_PATH/nginx"
    export NGINX_ACCESS_LOG="$LOG_PATH/nginx/access.log"
    export NGINX_ERROR_LOG="$LOG_PATH/nginx/error.log"
else
    export NGINX_ACCESS_LOG=/dev/stdout
    export NGINX_ERROR_LOG=stderr
fi

# 只替换容器参数，保留 Nginx 的 $host、$uri 等请求变量。
# shellcheck disable=SC2016
envsubst '$NGINX_WORKER_PROCESSES $NGINX_WORKER_CONNECTIONS $NGINX_UPSTREAM_KEEPALIVE $NGINX_ACCESS_LOG $NGINX_ERROR_LOG $PANSOU_HOST $PANSOU_PORT' \
    < /app/nginx.conf.template > /etc/nginx/nginx.conf

{
    if [[ -f /app/data/ssl/fullchain.pem && -f /app/data/ssl/privkey.pem ]]; then
        cat <<EOF
server {
    listen 80 reuseport backlog=$HTTP_LISTEN_BACKLOG;
    server_name $DOMAIN;

    # 容器探针走本地 HTTP，外部请求仍跳转到 HTTPS。
    location = /api/health {
        if (\$remote_addr != 127.0.0.1) { return 301 https://\$host\$request_uri; }
        proxy_pass http://pansou_backend;
        proxy_read_timeout 10s;
    }
    location / { return 301 https://\$host\$request_uri; }
}

server {
    listen 443 ssl reuseport backlog=$HTTP_LISTEN_BACKLOG;
    http2 on;
    server_name $DOMAIN;
    ssl_certificate /app/data/ssl/fullchain.pem;
    ssl_certificate_key /app/data/ssl/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;
    ssl_session_tickets off;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Frame-Options SAMEORIGIN;
    add_header X-XSS-Protection "1; mode=block";
EOF
    elif [[ -e /app/data/ssl/fullchain.pem || -e /app/data/ssl/privkey.pem ]]; then
        echo "启用 HTTPS 需要同时提供 /app/data/ssl 下的 fullchain.pem 和 privkey.pem" >&2
        exit 1
    else
        cat <<EOF
server {
    listen 80 reuseport backlog=$HTTP_LISTEN_BACKLOG;
    server_name $DOMAIN;
EOF
    fi
    cat <<'EOF'
    root /app/frontend/dist;
    index index.html;
    add_header X-Content-Type-Options nosniff always;
    add_header Cache-Control $html_cache_control;

    location = /api/health {
        proxy_pass http://pansou_backend;
        proxy_read_timeout 10s;
        proxy_send_timeout 5s;
    }

    # 管理路径始终转发给后端，包括带静态文件后缀的路径。
    location ^~ /api/     { proxy_pass http://pansou_backend; }
    location ^~ /qqpd/    { proxy_pass http://pansou_backend; }
    location ^~ /weibo/   { proxy_pass http://pansou_backend; }

    location ^~ /gying/ {
        proxy_pass http://pansou_backend;
        proxy_read_timeout 180s;
        proxy_send_timeout 30s;
    }
    location ^~ /woniu/ {
        proxy_pass http://pansou_backend;
        proxy_read_timeout 180s;
        proxy_send_timeout 30s;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        gzip_static on;
        expires 30d;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
} > /etc/nginx/conf.d/default.conf
nginx -t

# 探针失败时 Docker 没有启动停止倒计时。给卡住的子进程也设退出期限。
stop_service() {
    local pid=$1 signal=$2 deadline=$((SECONDS + $3))
    kill -s "$signal" "$pid" 2>/dev/null || return 0
    while kill -0 "$pid" 2>/dev/null; do
        if (( SECONDS >= deadline )); then
            echo "进程 $pid 收到 $signal 后仍未退出，强制停止" >&2
            kill -KILL "$pid" 2>/dev/null || true
            break
        fi
        sleep 0.2
    done
    wait "$pid" 2>/dev/null || true
}

# 先让 Nginx 排空连接，再通知 Rust 落盘。总时限小于 Compose 的 90 秒。
cleanup() {
    trap - EXIT TERM INT QUIT
    if [[ -n ${timer_pid:-} ]]; then
        kill "$timer_pid" 2>/dev/null || true
    fi
    if [[ -n ${nginx_pid:-} ]]; then
        stop_service "$nginx_pid" QUIT 20
    fi
    if [[ -n ${backend_pid:-} ]]; then
        stop_service "$backend_pid" TERM 60
    fi
}
trap cleanup EXIT
trap 'exit 0' TERM INT QUIT

if [[ -n ${LOG_PATH:-} ]]; then
    ./pansou >> "$LOG_PATH/backend/pansou.log" 2>&1 &
else
    ./pansou &
fi
backend_pid=$!

until curl --noproxy '*' -fs --max-time "$HEALTH_CHECK_TIMEOUT" -o /dev/null \
    "http://$PANSOU_HOST:$PANSOU_PORT/api/health"; do
    if ! kill -0 "$backend_pid" 2>/dev/null || (( SECONDS >= 30 )); then
        echo "PanSou 后端启动失败" >&2
        exit 1
    fi
    sleep 1
done

nginx -g 'daemon off;' &
nginx_pid=$!
failures=0
while true; do
    sleep "$HEALTH_CHECK_INTERVAL" &
    timer_pid=$!
    # Bash 5.1+。任一服务退出时立刻结束容器，由 Docker 按重启策略恢复。
    if ! wait -n -p finished || [[ $finished != "$timer_pid" ]]; then
        echo "PanSou 后端或 Nginx 意外退出" >&2
        exit 1
    fi
    timer_pid=
    if /app/healthcheck.sh; then
        failures=0
    else
        failures=$((failures + 1))
        echo "PanSou 健康检查失败 ($failures/$HEALTH_CHECK_RETRIES)" >&2
        if (( failures >= HEALTH_CHECK_RETRIES )); then
            exit 1
        fi
    fi
done
