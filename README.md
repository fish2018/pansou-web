# PanSou Web

🚀 镜像集成 PanSou Web、Nginx 和 Rust 后端，开箱即用。

[![Multi-Arch](https://img.shields.io/badge/arch-amd64%20%7C%20arm64-blue)](https://github.com/fish2018/pansou-web)

## 快速开始

### Docker Compose（推荐）

全新部署请准备 Docker Compose v2，新建并进入一个空目录，再执行以下命令。已经克隆本仓库时，在项目根目录从复制 `env.example` 开始。旧部署先核对挂载、镜像版本和账号数据，见[数据与运维](#数据与运维)。

`env.example` 用 `PANSOU_PUBLISH=127.0.0.1:8080` 将容器的 HTTP 端口 80 映射到本机。8080 是示例端口。如果该端口已占用，启动前在 `.env` 中改用空闲端口，并同步修改下方访问地址。

```bash
curl -fsSLO https://raw.githubusercontent.com/fish2018/pansou-web/main/docker-compose.yml
curl -fsSLO https://raw.githubusercontent.com/fish2018/pansou-web/main/env.example
cp -n env.example .env
chmod 600 .env
docker compose --env-file .env config --quiet
docker compose --env-file .env up -d --wait
curl -fsS http://127.0.0.1:8080/api/health
```

在部署主机打开 <http://127.0.0.1:8080>。运行 `docker compose port pansou 80` 可查看实际映射。省略 `PANSOU_PUBLISH` 时，Compose 默认发布到所有网卡的 80 端口。对外开放前配置认证和 HTTPS。

升级时先更新 Compose 文件，逐项合并新版 `env.example`。旧 `.env` 和当前终端导出的同名变量优先于 Compose 默认值。保留端口、来源和认证等自定义配置，检查旧的内存、工作线程、Nginx 进程和连接限制，重建容器后核对生效值。

```bash
# 修改 .env 后检查并应用配置
docker compose config --quiet
# 升级镜像时先执行 docker compose pull pansou
docker compose up -d --force-recreate --wait
docker compose exec pansou nginx -T
docker compose port pansou 80
docker compose exec -T pansou /app/healthcheck.sh
docker compose logs --tail 100 -f pansou
```

### 直接使用 docker run

`-p` 使用 `绑定地址:宿主机端口:容器端口` 格式，可将示例中的 8080 换成空闲的宿主机端口。

```bash
docker run -d --name pansou-app --restart unless-stopped --stop-timeout 90 \
  -p 127.0.0.1:8080:80 -v pansou-data:/app/data \
  --memory 2g --ulimit nofile=65536:65536 \
  --sysctl net.core.somaxconn=8192 --sysctl net.ipv4.tcp_max_syn_backlog=8192 \
  --log-driver json-file --log-opt mode=non-blocking --log-opt max-buffer-size=4m \
  --log-opt max-size=20m --log-opt max-file=3 \
  ghcr.io/fish2018/pansou-web:latest
```

需要自定义服务参数时，在镜像名之前加 `-e 变量名=值`。`PANSOU_PUBLISH`、`PANSOU_MEM_LIMIT` 和 `TCP_MAX_SYN_BACKLOG` 是 Compose 变量，直接运行容器时分别用 `-p`、`--memory` 和 `--sysctl net.ipv4.tcp_max_syn_backlog=值`。

### 独立部署前端

已有 PanSou 后端时，可下载最新的前端静态文件和校验文件，放在同一目录中执行校验和解压。[dist.zip](https://github.com/fish2018/pansou-web/releases/latest/download/dist.zip) · [dist.zip.sha256](https://github.com/fish2018/pansou-web/releases/latest/download/dist.zip.sha256)

```sh
sha256sum -c dist.zip.sha256
unzip dist.zip
```

将解压后的 `dist/` 设为站点根目录，把 `/api/`、`/qqpd/`、`/gying/`、`/weibo/` 和 `/woniu/` 原路径转发到 PanSou 后端。其余路径找不到静态文件时返回 `/index.html`。[Nginx 配置示例](start.sh)

### 本地开发

在相邻的 `pansou` 目录执行 `docker compose up -d --wait`，或启动本地编译的 Rust API，监听 8888 端口。然后在本目录启动前端。

```sh
npm ci
npm run dev -- --strictPort
```

打开 <http://localhost:3000>。Vite 默认将 API 和账号管理请求转发到 `http://localhost:8888`。后端在另一台机器时，可通过 `VITE_API_BASE_URL` 设置其 8888 地址。

## 镜像构建

一体化镜像构建时从 [PanSou](https://github.com/fish2018/pansou) 的 `main` 分支选定同一提交，分别在 AMD64 和 ARM64 上编译 Rust 后端。镜像标签 `io.github.fish2018.pansou.revision` 记录后端提交。向 `main` 推送会发布 `latest`，推送语义化版本标签会发布相应版本。拉取请求会构建并验证镜像启动。

镜像发布成功后，工作流将同一次前端构建生成的 `dist.zip` 和 SHA-256 校验文件发布到 GitHub Releases。`main` 使用 `build-<提交 SHA 前 12 位>`，推送 `v*` 标签时使用该标签。[历史版本](https://github.com/fish2018/pansou-web/releases)

[镜像构建工作流](.github/workflows/build-docker.yml) · [后端文档](https://github.com/fish2018/pansou) · [API 文档](https://github.com/fish2018/pansou/blob/main/docs/API.md)

## 支持架构

镜像支持以下CPU架构：
- `linux/amd64` - Intel/AMD 64位处理器
- `linux/arm64` - ARM 64位处理器

Docker会自动选择适合您系统的架构版本。

## 环境变量

运行时参数写在 Compose 同目录的 `.env`。`VITE_API_BASE_URL` 仅控制 Vite 开发服务器。集成镜像启动时按模板生成 Nginx 配置，代理到同容器的 Rust 后端。[配置示例](env.example) · [Compose 配置](docker-compose.yml) · [Nginx 模板](nginx.conf.template)

### 端口与来源

| 变量名 | 默认值 | 说明 |
|---|---|---|
| `PANSOU_PUBLISH` | `80` | 宿主机的 `地址:端口` 或端口号，映射到容器的 80。`env.example` 只绑定本机的 `127.0.0.1:8080` |
| `DOMAIN` | `localhost` | Nginx 服务域名，填写主机名 |
| `PANSOU_HOST` / `PANSOU_PORT` | `127.0.0.1` / `8888` | Nginx 上游地址和 Rust 端口，外部只需访问 Nginx |
| `CHANNELS` | 111 个 TG 频道 | 以逗号分隔，覆盖默认列表 |
| `ENABLED_PLUGINS` | [51 个插件](Dockerfile) | 逗号分隔的插件 ID 覆盖默认值，显式留空关闭全部插件 |
| `PROXY` / `NO_PROXY` | 空 | 出站代理和排除地址。使用容器可达的主机与端口，例如同一 Docker 网络内的 `socks5://proxy:1080` |

首次使用时，前端默认选中 `/api/health` 返回的全部插件。旧版选择的 `imjiaozi` 归入 `quarkres`，其域名作为该插件的备用入口。浏览器已保存自选列表时，可在“搜索插件”中勾选新增插件，再点“保存配置”。

### 性能配置

默认配置面向 **4 核、4 GiB 及以上**的主机。可使用 4 核时，Nginx 自动启动 4 个工作进程，Rust 使用 4 个 Tokio 工作线程，内存预算允许 30 个搜索批次并行。相同关键词和来源的请求可以合并，首次搜索多个来源可能占用多个批次。部署后通过 `/api/health` 的 `resources.http`、`resources.budget.max_batches` 和 `resources.outbound_limit` 核对后端实际限制。

| 变量名 | 默认值 | 作用 |
|---|---|---|
| `PANSOU_MEM_LIMIT` / `PANSOU_MEMORY_MIB` | `2g` / `1152` | Compose 容器内存上限和 Rust 内部预算（MiB），给 Nginx、连接和文件缓存预留余量 |
| `TOKIO_WORKER_THREADS` / `MALLOC_ARENA_MAX` | 自动 / `4` | Tokio 按可用 CPU 选择线程数，自动最多 16 个。后者限制每个进程的 glibc 分配区数量 |
| `NGINX_WORKER_PROCESSES` / `NGINX_WORKER_CONNECTIONS` | `auto` / `32768` | 按可用 CPU 和配额自动启动 1–8 个工作进程。连接槽按进程计算，客户端和上游均占用 |
| `NGINX_UPSTREAM_KEEPALIVE` | `128` | 每个 Nginx 工作进程可复用的空闲后端连接上限 |
| `HTTP_LISTEN_BACKLOG` / `TCP_MAX_SYN_BACKLOG` | `8192` / `8192` | 前者设置 Nginx、Rust 监听队列和容器的 `somaxconn`，后者设置容器半连接队列上限 |
| `HTTP_MAX_CONNS` / `HTTP_IDLE_TIMEOUT` | `16384` / `60` | Rust 入站连接上限和空闲超时（秒） |
| `HTTP_MAX_IDLE_PER_HOST` / `UPSTREAM_IDLE_CONN_TIMEOUT_SECONDS` | `12` / `60` | Rust 出站连接池每个主机的空闲连接上限和空闲超时（秒） |
| `HTTP_POOL_MIB` / `HTTP_INFLIGHT_MIB` / `HTTP_PARSER_MIB` | `16` / `96` / `48` | 出站连接池、在途正文和解析预算上限（MiB） |
| `CONCURRENCY` | 镜像自动，Compose 为 `256` | 频道数 + 启用的插件数 + 10，镜像默认 172。自动最多 256，显式设置最多 512 |
| `OUTBOUND_MAX_CONCURRENCY` | `160` | 全局出站并发上限，单主机最多 12 |
| `SEARCH_ADMISSION_MAX_WAITERS` / `SEARCH_ADMISSION_WAIT_MS` | `128` / `150` | 等待新批次名额的队列上限和等待时间（毫秒），等待时间设为 0 时立即尝试 |
| `ASYNC_RESPONSE_TIMEOUT` | `4` | 首次响应等待秒数。插件和单频道默认期限均为 10 秒 |
| `CACHE_ENABLED` / `CACHE_TTL` | `true` / `60` | 启用搜索缓存，TTL 单位为分钟 |
| `CACHE_L1_MIB` / `CACHE_MAX_SIZE` / `CACHE_SHARDS` | `48` / `512` / `4` | 一级内存缓存预算、持久化逻辑容量（MiB）及磁盘分片数 |
| `CACHE_REDB_MIB` / `CACHE_QUEUE_MIB` / `CHECK_CACHE_MIB` | `16` / `16` / `12` | redb 页缓存、写入队列和验链缓存预算上限（MiB） |

Compose 将每个进程的 `nofile` 软、硬限制均设为 65536。镜像构建时预压缩较大的 JS、CSS 和 SVG，Nginx 根据客户端支持情况发送预压缩文件或动态压缩 JSON。代理响应使用内存缓冲，避免写入临时文件。

资源受限时，根据容器可用内存和 CPU 调整预算。需要减少每次搜索的出站请求时，从 `/api/health` 查看已启用的频道与插件，用代表性关键词比较各来源的响应时间和新增有效结果，再设置 `CHANNELS` 和 `ENABLED_PLUGINS`。[部署参数与容量规划](https://github.com/fish2018/pansou/blob/main/docs/系统开发设计文档.md#10-部署参数与容量规划)

### 认证与 HTTPS

默认 `AUTH_ENABLED=false`，任何可访问服务的人都能管理已启用的账号插件。公网使用时请在 `.env` 设置下列参数。账号按 `用户名:密码` 填写，多组用逗号分隔。用 `openssl rand -hex 32` 生成独立签名密钥并保存，便于重建后继续验证有效令牌。同一实例的登录用户共享上游会话。[账号管理接口](https://github.com/fish2018/pansou/blob/main/docs/API.md#账号管理)

```dotenv
AUTH_ENABLED=true
AUTH_USERS='admin:替换为随机强密码'
AUTH_JWT_SECRET=替换为生成的随机密钥
AUTH_TOKEN_EXPIRY=24
```

- **宿主机终止 TLS**。将 `PANSOU_PUBLISH` 绑定到回环地址，反向代理上游使用实际发布的 HTTP 地址。按 `env.example` 部署时，上游为 `http://127.0.0.1:8080`。容器的 `/app/data/ssl` 保持为空。
- **容器终止 TLS**。设置 `PANSOU_PUBLISH=80`、`DOMAIN=你的域名`。在 Compose 中同时启用 `443:443` 和 `./ssl:/app/data/ssl:ro`，将完整证书链和私钥分别放在 `./ssl/fullchain.pem`、`./ssl/privkey.pem`。启动脚本检测到一对证书后开启 HTTPS 并重定向外部 HTTP 请求。只提供其中一个文件会导致启动失败。内置 HSTS 有效期为两年且包含子域名，建议使用专用域名。

证书续期后执行 `docker compose exec pansou nginx -t`，通过后执行 `docker compose exec pansou nginx -s reload`。首次增加或移除证书时运行 `docker compose up -d --force-recreate --wait`，让启动脚本重新生成配置。

## 数据与运维

- Compose 默认使用命名卷 `pansou-data` 挂载 `/app/data`。其中 `cache/search` 存搜索缓存，`cache/checks` 存验链缓存，`cache/accounts` 存账号状态，`ssl` 存可选证书。需要绑定宿主机目录时，可使用相对路径，例如 `./data:/app/data`。备份时停服并保存完整目录。
- Compose 使用 Docker 非阻塞日志，缓冲区为 4 MiB，写满时可能丢日志。单文件 20 MiB，保留 3 个文件。兼容文件日志时设置 `LOG_PATH=/app/data/logs`，分别轮转 `nginx/access.log`、`nginx/error.log` 和 `backend/pansou.log`。Nginx 轮转后执行 `docker compose exec pansou nginx -s reopen`。
- 容器内监控经 Nginx 访问 `/api/health`，默认每 30 秒检查一次，超时 5 秒，连续失败 3 次或任一服务退出时结束容器，由 `unless-stopped` 恢复。对应变量为 `HEALTH_CHECK_INTERVAL`、`HEALTH_CHECK_TIMEOUT` 和 `HEALTH_CHECK_RETRIES`。Docker 健康状态另由镜像探针上报。
- 升级前核对数据卷、证书和自定义挂载。若曾覆盖镜像内的启动脚本或 Nginx 配置，请将自定义项迁入新版配置。旧版使用独立健康检查服务时，先核对依赖它的容器，再决定是否停用该服务。
