FROM nginx:stable

# 服务和探针使用 Bash、curl，envsubst 只渲染指定的 Nginx 模板变量。
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash ca-certificates curl gettext-base tzdata \
    && rm -rf /var/lib/apt/lists/*

ENV TZ=Asia/Shanghai \
    PANSOU_PORT=8888 \
    PANSOU_HOST=127.0.0.1 \
    CACHE_PATH=/app/data/cache \
    NGINX_WORKER_PROCESSES=auto \
    NGINX_WORKER_CONNECTIONS=32768 \
    NGINX_UPSTREAM_KEEPALIVE=128

# 默认插件配置
ENV ENABLED_PLUGINS=5266ys,btbtlb,buerchen,clmao,clxiong,cyg,diduan,duanjuw,duoduo,dygang,dyyj,dyyjpro,erxiaopan,feikuai,gying,haitunsou,hdmoli,hjzhencai,huban,ikantv,imjiaozi,jutoushe,kkv,labi,leso,lou1,meitizy,melost,muou,nyaa,ouge,qqpd,quark4k,quarkres,quarksoo,quarktv,sousou,susu,thepiratebay,u3c3,wanou,weibo,woniu,xb6v,xiaoban,xiaoyu,xiaozhang,xkykmovie,xuexizhinan,yunso,yunsou,zxzj

# 默认Telegram频道配置
ENV CHANNELS=tgsearchers7,Aliyun_4K_Movies,yunpanx,yp123pan,yunpanxunlei,tianyifc,peccxinpd,gotopan,PanjClub,baicaoZY,MCPH02,MCPH03,bdwpzhpd,Q66Share,ucwpzy,shareAliyun,Quark_Movies,XiangxiuNBB,ucquark,xx123pan,yingshifenxiang123,zyfb123,Lsp115,taoxgzy,Channel_Shares_115,vip115hot,wp123zy,yunpan139,yunpan189,yunpanuc,yydf_hzl,leoziyuan,yoyokuakeduanju,TG654TG,QukanMovie,yeqingjie_GJG666,movielover8888_film3,Baidu_netdisk,D_wusun,FLMdongtianfudi,KaiPanshare,rjyxfx,PikPak_Share_Channel,newproductsourcing,QuarkFree,yunpanNB,kkdj001,xxzlzn,pxyunpanxunlei,jxwpzy,kuakedongman,xiangnikanj,solidsexydoll,guoman4K,zdqxm,kduanju,cilidianying,CBduanju,SharePanFilms,dzsgx,BooksRealm,douerpan,Netdisk_Movies,yunpanquark,ciliziyuanku,jzmm_123pan,wpan8,mqte5,regengguangya,regeng115,regeng123,yy80986098,pan_guangya,guangyapan_episode,guangya_hdhive,guangyapindao,quark_res,domgmingapk,dianying4k,tgbokee,ucshare,gokuapan,WFYSFX03,gimy100,gimy115iso,fcij5,xvth5,xuexiziliaobaibaoku,phzvip,jdbigdiscount,youxigs,zhoulanziyuan,seedhub_pro,jnjy_5,xxziliao,wpzyk,ruanjianfenxiang77,jpnd5,XunLeiPinDao,a123fxme,WPpindao,kuyupan,djya5,zh_vip,gdsharing,guangyaya2026,alyp_17362,baidyunpan,yunpans,rbzhwpzy,Panzi88com

# 工作线程按可用 CPU 数计算，来源任务按启用的来源数量计算。
ENV CACHE_ENABLED=true \
    CACHE_TTL=60 \
    MALLOC_ARENA_MAX=4 \
    PANSOU_MEMORY_MIB=1152 \
    HTTP_LISTEN_BACKLOG=8192 \
    HTTP_MAX_CONNS=16384 \
    HTTP_IDLE_TIMEOUT=60 \
    UPSTREAM_IDLE_CONN_TIMEOUT_SECONDS=60 \
    HTTP_POOL_MIB=16 \
    HTTP_INFLIGHT_MIB=96 \
    HTTP_PARSER_MIB=48 \
    OUTBOUND_MAX_CONCURRENCY=160 \
    SEARCH_ADMISSION_MAX_WAITERS=128 \
    SEARCH_ADMISSION_WAIT_MS=150 \
    ASYNC_RESPONSE_TIMEOUT=4 \
    PLUGIN_TIMEOUT=6 \
    TG_CHANNEL_REQUEST_TIMEOUT_SECONDS=6 \
    CACHE_MAX_SIZE=512 \
    CACHE_L1_MIB=48 \
    CACHE_REDB_MIB=16 \
    CACHE_QUEUE_MIB=16 \
    CHECK_CACHE_MIB=12 \
    HEALTH_CHECK_INTERVAL=30 \
    HEALTH_CHECK_TIMEOUT=5 \
    HEALTH_CHECK_RETRIES=3

WORKDIR /app
ARG TARGETARCH
COPY frontend-dist /app/frontend/dist/
# 为带内容哈希的前端资源预先生成 gzip，保留原文件供其他客户端使用。
RUN find /app/frontend/dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' \) \
    -size +1023c -exec gzip -n -9 -k -f {} +
COPY --chmod=0755 pansou-${TARGETARCH} /app/pansou
COPY nginx.conf.template /app/
COPY --chmod=0755 start.sh /app/

# 通过 Nginx 访问实际后端。HTTPS 模式下也要求探针收到 200。
COPY --chmod=0755 <<'EOF' /app/healthcheck.sh
#!/bin/sh
set -eu
status=$(curl --noproxy '*' -sS --max-time "${HEALTH_CHECK_TIMEOUT:-5}" \
    -o /dev/null -w '%{http_code}' http://127.0.0.1/api/health)
[ "$status" = 200 ]
EOF

RUN mkdir -p /app/data/cache /app/data/ssl
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD ["/app/healthcheck.sh"]
EXPOSE 80 443
VOLUME ["/app/data"]
CMD ["/app/start.sh"]
