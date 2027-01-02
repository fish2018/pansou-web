<template>
  <div class="api-docs">
    <div v-if="copyMessage" role="status" class="copy-message">{{ copyMessage }}</div>

    <!-- 导航选项卡 -->
    <div class="api-tabs" role="group" aria-label="接口分类">
      <button 
        v-for="tab in tabs" 
        :key="tab.id"
        @click="activeTab = tab.id"
        class="tab-button"
        :class="{ 'tab-active': activeTab === tab.id }"
        :aria-pressed="activeTab === tab.id"
        :title="tab.name"
        :aria-label="tab.name"
      >
        <span class="tab-icon">
          <svg v-if="tab.id === 'accounts'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="7" r="4" />
            <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
          </svg>
          <component v-else :is="tab.icon" :size="20" />
        </span>
        <span class="tab-name">{{ tab.name }}</span>
      </button>
    </div>

    <!-- 搜索文档 -->
    <div v-if="activeTab === 'search'" class="api-section">
      <div class="api-header">
        <h2 class="api-title">搜索</h2>
        <div class="api-methods">
          <span class="method-badge post">POST</span>
          <span class="method-badge get">GET</span>
          <span class="endpoint-url">/api/search</span>
        </div>
      </div>

      <div class="api-content">
        <!-- Authorization Header -->
        <div class="auth-header-section">
          <div class="auth-header-form">
            <div class="form-group">
              <label for="search-debug-token">认证令牌</label>
              <div class="auth-input-wrapper">
                <span class="auth-prefix">Bearer</span>
                <input 
                  id="search-debug-token" v-model="authToken"
                  class="form-input auth-input" 
                  type="password" :placeholder="authEnabled ? '请先登录或在认证 API 调试获取令牌' : '留空即可'"
                />
              </div>
              <p class="auth-hint">
                {{ tokenStatus }}
              </p>
            </div>
          </div>
        </div>
        
        <!-- 参数说明 -->
        <details class="params-section">
          <summary>请求参数</summary>
          <p class="auth-hint">GET 的列表以逗号分隔，对象转为 JSON 后随查询字符串编码。POST 直接传数组和对象。</p>
          <div class="params-table">
            <div class="param-header">
              <span>参数名</span>
              <span>类型</span>
              <span>必填</span>
              <span>描述</span>
            </div>
            <div class="param-row" v-for="param in searchParams" :key="param.name">
              <span class="param-name">{{ param.name }}</span>
              <span class="param-type">{{ param.type }}</span>
              <span class="param-required" :class="{ 'required': param.required }">
                {{ param.required ? '是' : '否' }}
              </span>
              <span class="param-desc">{{ param.description }}</span>
            </div>
          </div>
        </details>

        <!-- 在线调试 -->
        <div class="debug-section">
          <h3 class="section-title">在线调试</h3>
          <div class="debug-form search-form">
            <div class="form-group">
              <label for="search-keyword">关键词 *</label>
              <input id="search-keyword" v-model="searchForm.kw" @keydown.enter.prevent="!$event.isComposing && !searchLoading && testSearchAPI()" class="form-input" placeholder="例如，凡人修仙传" />
            </div>

            <div class="form-group">
              <label for="search-method">请求方法</label>
              <select id="search-method" v-model="searchMethod" class="form-select">
                <option value="POST">POST</option>
                <option value="GET">GET</option>
              </select>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label>结果类型</label>
                <select v-model="searchForm.res" class="form-select">
                  <option value="merged_by_type">merged_by_type - 按盘合并</option>
                  <option value="all">all - 返回所有结果</option>
                  <option value="results">results - 仅返回results</option>
                </select>
              </div>
              <div class="form-group">
                <label>数据来源</label>
                <select v-model="searchForm.src" class="form-select" @change="onSourceChange">
                  <option value="all">all - 全部来源</option>
                  <option value="tg">tg - 仅Telegram</option>
                  <option value="plugin">plugin - 仅插件</option>
                </select>
              </div>
            </div>

            <div class="form-row flags">
              <div class="form-group flag-group">
                <label><input v-model="searchForm.tags" type="checkbox" class="form-checkbox" /> 返回媒体标签</label>
                <label><input v-model="searchForm.refresh" type="checkbox" class="form-checkbox" /> 重新采集</label>
              </div>
              <label class="form-group">
                链接状态
                <select v-model="searchForm.validity" class="form-select">
                  <option value="">省略 validity（默认 all）</option>
                  <option value="all">all · 全部状态</option>
                  <option value="valid_or_unknown">valid_or_unknown · 有效和未知</option>
                  <option value="valid">valid · 仅有效</option>
                </select>
              </label>
            </div>

            <details class="advanced full-row">
              <summary>指定来源、网盘与扩展参数</summary>
              <div class="advanced-grid">
                <div class="form-group full-row">
                  <label>网盘类型</label>
                  <input v-model="searchForm.cloud_types" class="form-input" placeholder="baidu,aliyun,quark等，用逗号分隔" />
                </div>

                <!-- 插件列表 - 只在非Telegram时显示 -->
                <div v-if="searchForm.src !== 'tg'" class="form-group conditional-field" :class="{ 'full-row': searchForm.src !== 'all' }">
                  <label>
                    插件列表
                    <span class="field-status" v-if="searchForm.src === 'plugin'">仅插件模式</span>
                  </label>
                  <input v-model="searchForm.plugins" class="form-input" placeholder="插件名,用逗号分隔，留空使用默认" />
                </div>

                <!-- 频道列表 - 只在非仅插件时显示 -->
                <div v-if="searchForm.src !== 'plugin'" class="form-group conditional-field" :class="{ 'full-row': searchForm.src !== 'all' }">
                  <label>
                    频道列表
                    <span class="field-status" v-if="searchForm.src === 'tg'">仅Telegram模式</span>
                  </label>
                  <input v-model="searchForm.channels" class="form-input" placeholder="频道名,用逗号分隔，留空使用默认" />
                </div>

                <div class="form-group">
                  <label>扩展参数 (JSON)</label>
                  <textarea v-model="searchForm.ext" class="form-textarea" placeholder='{"title_en":"English Title"}'></textarea>
                </div>

                <div class="form-group">
                  <label>过滤配置 (JSON)</label>
                  <textarea v-model="searchForm.filter" class="form-textarea" placeholder='{"include":["高码","hdr"],"exclude":["预告","抢先"]}'></textarea>
                  <p class="filter-hint">
                    include 任一命中即保留，exclude 任一命中即排除。
                  </p>
                </div>

                <label class="form-group">兼容参数 conc
                  <input v-model="searchForm.conc" class="form-input" type="number" step="1" placeholder="可省略，并发由服务端调度" />
                </label>
              </div>
            </details>
            <div class="form-actions">
              <button @click="testSearchAPI" class="test-button" :disabled="searchLoading">
                {{ searchLoading ? '请求中...' : '发送请求' }}
              </button>
              <button :disabled="searchLoading" @click="clearSearchForm" class="clear-button">
                清空表单
              </button>
            </div>
          </div>

          <div class="exchange">
            <!-- 请求预览 -->
            <div class="request-preview">
              <h4>请求预览</h4>
              <div class="code-block">
                <pre><code>{{ generateSearchRequest() }}</code></pre>
                <button @click="copyToClipboard(generateSearchRequest())" class="copy-btn">复制</button>
              </div>
            </div>

            <!-- 响应结果 -->
            <div v-if="searchResponse" class="response-section" aria-live="polite">
              <h4>响应结果</h4>
              <div class="response-status" :class="searchResponse.success ? 'success' : 'error'">
                <span>{{ searchResponse.success ? '请求成功' : '请求失败' }}</span>
                <span class="status-code">{{ searchResponse.status }}</span>
              </div>
              <div class="code-block response-body">
                <pre><code>{{ JSON.stringify(searchResponse.data, null, 2) }}</code></pre>
                <button @click="copyToClipboard(JSON.stringify(searchResponse.data, null, 2))" class="copy-btn">复制</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 响应字段说明 -->
        <details class="response-fields">
          <summary>响应字段</summary>
          <div class="params-table response-table">
            <div class="param-header response-header">
              <span>字段名</span>
              <span>类型</span>
              <span>描述</span>
            </div>
            <div class="param-row response-row" v-for="field in searchResponseFields" :key="field.name">
              <span class="param-name">{{ field.name }}</span>
              <span class="param-type">{{ field.type }}</span>
              <span class="param-desc">{{ field.description }}</span>
            </div>
          </div>
        </details>
      </div>
    </div>

    <!-- 认证文档 -->
    <div v-if="activeTab === 'auth'" class="api-section">
      <div class="api-header">
        <h2 class="api-title">认证</h2>
        <div class="api-methods">
          <span class="method-badge post">POST</span>
          <span class="endpoint-url">/api/auth/{{ authMethod }}</span>
        </div>
      </div>

      <div class="api-content">
        <!-- 在线调试 -->
        <div class="debug-section">
          <h3 class="section-title">在线调试</h3>
          <div class="debug-form">
            <div class="form-group">
              <label>接口类型</label>
              <select v-model="authMethod" :disabled="authLoading" @change="authResponse = null" class="form-select">
                <option value="login">登录 - /api/auth/login</option>
                <option value="verify">验证 - /api/auth/verify</option>
                <option value="logout">登出 - /api/auth/logout</option>
              </select>
            </div>

            <div v-if="authMethod === 'login'" class="form-row">
              <div class="form-group">
                <label>用户名 *</label>
                <input v-model="authForm.username" class="form-input" placeholder="输入用户名" />
              </div>
              <div class="form-group">
                <label>密码 *</label>
                <input v-model="authForm.password" type="password" class="form-input" placeholder="输入密码" />
              </div>
            </div>

            <div v-if="authMethod === 'verify'" class="form-group">
              <p class="auth-hint">
                将使用当前选用的令牌进行验证
              </p>
            </div>

            <div v-if="authMethod === 'logout'" class="form-group">
              <p class="auth-hint">
                退出会清除调试令牌和手动输入的令牌。已签发的 JWT 在到期前仍可能有效。
              </p>
            </div>

            <div class="form-actions">
              <button @click="testAuthAPI" class="test-button" :disabled="authLoading">
                {{ authLoading ? '请求中...' : '发送请求' }}
              </button>
              <button :disabled="authLoading" @click="clearAuthForm" class="clear-button">
                清空
              </button>
            </div>
          </div>

          <div class="exchange">
            <!-- 请求预览 -->
            <div class="request-preview">
              <h4>请求预览</h4>
              <div class="code-block">
                <pre><code>{{ generateAuthRequest() }}</code></pre>
                <button @click="copyToClipboard(generateAuthRequest())" class="copy-btn">复制</button>
              </div>
            </div>

            <!-- 响应结果 -->
            <div v-if="authResponse" class="response-section" aria-live="polite">
              <h4>响应结果</h4>
              <div class="response-status" :class="authResponse.success ? 'success' : 'error'">
                <span>{{ authResponse.success ? '请求成功' : '请求失败' }}</span>
                <span class="status-code">{{ authResponse.status }}</span>
              </div>
              <div class="code-block response-body">
                <pre><code>{{ JSON.stringify(authResponse.data, null, 2) }}</code></pre>
                <button @click="copyToClipboard(JSON.stringify(authResponse.data, null, 2))" class="copy-btn">复制</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 接口说明 -->
        <details class="response-fields">
          <summary>接口详细说明</summary>
          
          <!-- 登录接口 -->
          <div class="info-card">
            <h4>登录接口 - /api/auth/login</h4>
            <div class="params-table">
              <div class="param-header">
                <span>参数名</span>
                <span>类型</span>
                <span>必填</span>
                <span>描述</span>
              </div>
              <div class="param-row">
                <span class="param-name">username</span>
                <span class="param-type">string</span>
                <span class="param-required required">是</span>
                <span class="param-desc">用户名</span>
              </div>
              <div class="param-row">
                <span class="param-name">password</span>
                <span class="param-type">string</span>
                <span class="param-required required">是</span>
                <span class="param-desc">密码</span>
              </div>
            </div>
            <div>
              <strong>响应示例</strong>
              <div class="code-block">
                <pre><code>{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_at": 1800000000,
  "username": "admin"
}</code></pre>
              </div>
            </div>
          </div>

          <p class="auth-hint">登录返回的 expires_at 为 Unix 秒。凭据错误返回 401，认证关闭返回 403。</p>

          <!-- 验证接口 -->
          <div class="info-card">
            <h4>验证接口 - /api/auth/verify</h4>
            <p>
              启用认证时发送 <code>Authorization: Bearer &lt;token&gt;</code>，请求体为空。关闭认证时返回 valid: true 和说明。
            </p>
            <div>
              <strong>响应示例 (成功):</strong>
              <div class="code-block">
                <pre><code>{
  "valid": true,
  "username": "admin"
}</code></pre>
              </div>
            </div>
            <div>
              <strong>响应示例 (失败):</strong>
              <div class="code-block">
                <pre><code>{
  "error": "未授权：令牌无效或已过期",
  "code": "AUTH_TOKEN_INVALID"
}</code></pre>
              </div>
            </div>
          </div>

          <!-- 退出接口 -->
          <div class="info-card">
            <h4>退出接口 - /api/auth/logout</h4>
            <p>
              POST 请求体为空。客户端清除令牌，已签发的 JWT 仍可能有效直到过期。
            </p>
            <div>
              <strong>响应示例:</strong>
              <div class="code-block">
                <pre><code>{
  "message": "退出成功"
}</code></pre>
              </div>
            </div>
          </div>
        </details>
      </div>
    </div>

    <!-- 健康检查文档 -->
    <div v-if="activeTab === 'health'" class="api-section">
      <div class="api-header">
        <h2 class="api-title">健康检查</h2>
        <div class="api-methods">
          <span class="method-badge get">GET</span>
          <span class="endpoint-url">/api/health</span>
        </div>
      </div>

      <div class="api-content">
        <!-- 接口说明 -->
        <div class="desc-section">
          <p class="api-description">检查API服务是否正常运行，返回服务状态、可用频道列表、插件信息与存活观测。</p>
        </div>

        <!-- 在线调试 -->
        <div class="debug-section">
          <h3 class="section-title">在线调试</h3>
          <div class="debug-form">
            <div class="form-actions">
              <button @click="testHealthAPI" class="test-button" :disabled="healthLoading">
                {{ healthLoading ? '请求中...' : '发送请求' }}
              </button>
            </div>
          </div>

          <div class="exchange">
            <!-- 请求预览 -->
            <div class="request-preview">
              <h4>请求预览</h4>
              <div class="code-block">
                <pre><code>GET /api/health</code></pre>
                <button @click="copyToClipboard('GET /api/health')" class="copy-btn">复制</button>
              </div>
            </div>

            <!-- 响应结果 -->
            <div v-if="healthResponse" class="response-section" aria-live="polite">
              <h4>响应结果</h4>
              <div class="response-status" :class="healthResponse.success ? 'success' : 'error'">
                <span>{{ healthResponse.success ? '请求成功' : '请求失败' }}</span>
                <span class="status-code">{{ healthResponse.status }}</span>
              </div>
              <div class="code-block response-body">
                <pre><code>{{ JSON.stringify(healthResponse.data, null, 2) }}</code></pre>
                <button @click="copyToClipboard(JSON.stringify(healthResponse.data, null, 2))" class="copy-btn">复制</button>
              </div>
            </div>
          </div>
        </div>

        <LivenessPanel />

        <!-- 响应字段说明 -->
        <details class="response-fields">
          <summary>响应字段</summary>
          <div class="params-table response-table">
            <div class="param-header response-header">
              <span>字段名</span>
              <span>类型</span>
              <span>描述</span>
            </div>
            <div class="param-row response-row" v-for="field in healthResponseFields" :key="field.name">
              <span class="param-name">{{ field.name }}</span>
              <span class="param-type">{{ field.type }}</span>
              <span class="param-desc">{{ field.description }}</span>
            </div>
          </div>
        </details>
      </div>
    </div>

    <!-- 链接检测文档 -->
    <div v-if="activeTab === 'check'" class="api-section">
      <div class="api-header">
        <h2 class="api-title">链接检测</h2>
        <div class="api-methods">
          <span class="method-badge post">POST</span>
          <span class="endpoint-url">{{ checkPath }}</span>
        </div>
      </div>
      <p class="auth-hint">status 只查询内存里的已有结果。links 优先复用缓存，必要时主动检测。两者按输入顺序返回结果，时间戳均为 Unix 毫秒。</p>
      <details class="info-card">
        <summary>磁力活跃度调试步骤</summary>
        <ol>
          <li>在健康检查确认 magnet_activity_version，再用同一账号搜索 merged_by_type，validity 设为 valid_or_unknown，取得原始链接和 source。</li>
          <li>选择 magnet，填入 URL、source 和 listed 或 public 模式，省略代理，发送 status。</li>
          <li>将同下标返回的 activity_plan 原样填入对应项，再选择 links 发送。没有计划时，按状态和 retry_at 决定是否稍后重新查询。</li>
        </ol>
        <p>activity.status 可为 seeded、peers_only、none_reported 或 unknown。仅新鲜的 seeded 映射为 valid。</p>
      </details>

      <div class="api-content">
        <div class="auth-header-section">
          <div class="auth-header-form">
            <div class="form-group">
              <label for="check-debug-token">认证令牌</label>
              <div class="auth-input-wrapper">
                <span class="auth-prefix">Bearer</span>
                <input
                  id="check-debug-token" v-model="authToken"
                  class="form-input auth-input"
                  type="password" :placeholder="authEnabled ? '请先登录或在认证 API 调试获取令牌' : '留空即可'"
                />
              </div>
              <p class="auth-hint">
                {{ tokenStatus }}
              </p>
            </div>
          </div>
        </div>

        <details class="params-section">
          <summary>请求参数</summary>
          <div class="params-table">
            <div class="param-header">
              <span>参数名</span>
              <span>类型</span>
              <span>必填</span>
              <span>描述</span>
            </div>
            <div class="param-row" v-for="param in checkParams" :key="param.name">
              <span class="param-name">{{ param.name }}</span>
              <span class="param-type">{{ param.type }}</span>
              <span class="param-required" :class="{ 'required': param.required }">
                {{ param.required ? '是' : '否' }}
              </span>
              <span class="param-desc">{{ param.description }}</span>
            </div>
          </div>
        </details>

        <div class="debug-section">
          <h3 class="section-title">在线调试</h3>
          <div class="debug-form check-form">
            <div class="form-group full-row">
              <label for="check-operation">检测操作</label>
              <select id="check-operation" v-model="checkMethod" :disabled="checkLoading" class="form-select" @change="checkResponse = null">
                <option value="status">查询已有状态 · /api/check/status</option>
                <option value="links">主动检测 · /api/check/links</option>
              </select>
            </div>
            <div class="form-group">
              <label>view_token</label>
              <input
                v-model="checkForm.view_token"
                class="form-input"
                placeholder="兼容字段，可省略"
              />
            </div>

            <div class="form-group">
              <label>proxy_url</label>
              <input
                v-model="checkForm.proxy_url"
                class="form-input"
                placeholder="可选，如 socks5://proxy.example.com:1080"
              />
              <p class="auth-hint">
                本次检测仅可指定公网代理，留空时使用后端默认配置。本机或内网代理请通过后端环境变量 PROXY 配置。
              </p>
            </div>

            <div class="form-group full-row">
              <label>检测项</label>
              <div class="check-items">
                <div
                  v-for="(item, index) in checkForm.items"
                  :key="`check-item-${index}`"
                  class="check-item-card"
                >
                  <div class="check-item-head">
                    <span class="check-item-title">检测项 {{ index + 1 }}</span>
                    <button
                      v-if="checkForm.items.length > 1"
                      type="button"
                      class="remove-item-button"
                      @click="removeCheckItem(index)"
                    >
                      删除
                    </button>
                  </div>

                  <div class="check-item-grid">
                    <div class="form-group">
                      <label>网盘类型 *</label>
                      <select v-model="item.disk_type" class="form-select">
                        <option v-for="type in detectableCloudTypes" :key="type.id" :value="type.id">
                          {{ type.name }} ({{ type.id }})
                        </option>
                      </select>
                    </div>

                    <div class="form-group check-item-url">
                      <label>链接 *</label>
                      <input
                        v-model="item.url"
                        class="form-input"
                        placeholder="输入完整分享链接"
                      />
                    </div>

                    <div class="form-group">
                      <label>提取码</label>
                      <input
                        v-model="item.password"
                        class="form-input"
                        placeholder="可选，未拼进链接时可填写"
                      />
                    </div>
                    <template v-if="item.disk_type === 'magnet'">
                      <label class="form-group">来源
                        <input v-model="item.source" class="form-input" placeholder="plugin:nyaa" />
                      </label>
                      <label class="form-group">活跃度模式
                        <select v-model="item.magnet_activity" class="form-select">
                          <option value="">省略</option>
                          <option value="listed">listed · 链接内允许的目标</option>
                          <option value="public">public · 可补充公共目标</option>
                        </select>
                      </label>
                      <label><input v-model="item.magnet_details" type="checkbox" class="form-checkbox" /> 请求 Tracker 明细</label>
                      <label v-if="checkMethod === 'links'" class="form-group check-item-url">activity_plan（JSON）
                        <textarea v-model="item.activity_plan" class="form-textarea" placeholder="粘贴 status 返回的完整查询计划"></textarea>
                      </label>
                    </template>
                  </div>
                </div>
              </div>

              <div class="check-actions">
                <button type="button" class="add-item-button" :disabled="checkForm.items.length >= 256" @click="addCheckItem">
                  + 添加检测项
                </button>
                <p class="auth-hint">
                  支持 1–256 项，返回顺序与提交顺序一致。
                </p>
              </div>
            </div>

            <div class="form-actions">
              <button @click="testCheckAPI" class="test-button" :disabled="checkLoading">
                {{ checkLoading ? '请求中...' : '发送请求' }}
              </button>
              <button :disabled="checkLoading" @click="clearCheckForm" class="clear-button">
                清空表单
              </button>
            </div>
          </div>

          <div class="exchange">
            <div class="request-preview">
              <h4>请求预览</h4>
              <div class="code-block">
                <pre><code>{{ generateCheckRequest() }}</code></pre>
                <button @click="copyToClipboard(generateCheckRequest())" class="copy-btn">复制</button>
              </div>
            </div>

            <div v-if="checkResponse" class="response-section" aria-live="polite">
              <h4>响应结果</h4>
              <div class="response-status" :class="checkResponse.success ? 'success' : 'error'">
                <span>{{ checkResponse.success ? '请求成功' : '请求失败' }}</span>
                <span class="status-code">{{ checkResponse.status }}</span>
              </div>
              <div class="code-block response-body">
                <pre><code>{{ JSON.stringify(checkResponse.data, null, 2) }}</code></pre>
                <button @click="copyToClipboard(JSON.stringify(checkResponse.data, null, 2))" class="copy-btn">复制</button>
              </div>
            </div>
          </div>
        </div>

        <details class="info-card">
          <summary>响应示例</summary>
          <div class="code-block"><pre><code>{{ JSON.stringify(checkExamples[checkMethod], null, 2) }}</code></pre></div>
          <p>主动检测的 ok、bad 分别映射到 valid、invalid。locked、unsupported、uncertain 均为 unknown。</p>
        </details>

        <details class="response-fields">
          <summary>响应字段</summary>
          <div class="params-table response-table">
            <div class="param-header response-header">
              <span>字段名</span>
              <span>类型</span>
              <span>描述</span>
            </div>
            <div class="param-row response-row" v-for="field in checkResponseFields" :key="field.name">
              <span class="param-name">{{ field.name }}</span>
              <span class="param-type">{{ field.type }}</span>
              <span class="param-desc">{{ field.description }}</span>
            </div>
          </div>
        </details>
      </div>
    </div>

    <div v-if="activeTab === 'accounts'" class="api-section">
      <div class="api-header">
        <h2 class="api-title">账号管理</h2>
      </div>
      <div class="api-content">
        <p class="api-description">开启认证时，登录后即可管理账号。可用插件由健康检查的 account_session_plugins 和 management_plugins 决定。</p>
        <div class="debug-section">
          <h3 class="section-title">在线调试</h3>
          <div class="debug-form">
            <label class="form-group">认证令牌
              <input v-model="authToken" type="password" class="form-input" placeholder="留空时复用调试或登录令牌" />
              <span class="auth-hint">{{ tokenStatus }}</span>
            </label>
            <label class="form-group full-row">接口
              <select v-model="accountMode" :disabled="accountLoading" class="form-select" @change="resetAccountForm">
                <option value="list">GET /api/accounts · 通用会话列表</option>
                <option value="session">POST /api/accounts/{plugin} · 通用会话操作</option>
                <option value="resolve">GET /{plugin}/{param} · 获取专用管理地址</option>
                <option value="manage">POST /{plugin}/{hash} · 专用管理操作</option>
              </select>
            </label>
            <label v-if="accountMode !== 'list'" class="form-group">插件
              <select v-model="accountPlugin" :disabled="accountLoading" class="form-select" @change="accountResponse = null; accountParam = ''; accountTarget = ''">
                <option value="">选择已注册插件</option>
                <option v-for="plugin in accountPlugins" :key="plugin" :value="plugin">{{ plugin }}</option>
              </select>
              <span v-if="!accountPlugins.length" class="auth-hint">健康检查未返回此类插件。</span>
            </label>
            <label v-if="accountMode === 'resolve' || accountMode === 'manage'" class="form-group">
              {{ accountMode === 'resolve' ? '站内稳定标识' : '64 位十六进制 hash' }}
              <input v-model.trim="accountParam" class="form-input" />
            </label>
            <label v-if="accountMode === 'session' || accountMode === 'manage'" class="form-group">请求体（JSON）
              <textarea v-model="accountBody" class="form-textarea" spellcheck="false" autocomplete="off"></textarea>
            </label>
            <div class="form-actions">
              <button type="button" class="test-button" :disabled="accountLoading" @click="testAccountAPI">
                {{ accountLoading ? '请求中…' : '发送请求' }}
              </button>
            </div>
          </div>
          <div class="exchange">
            <div class="request-preview">
              <h4>请求预览</h4>
              <div class="code-block">
                <pre><code>{{ previewRequest(buildAccountRequest) }}</code></pre>
                <button type="button" class="copy-btn" aria-label="复制请求" @click="copyToClipboard(previewRequest(buildAccountRequest))">复制</button>
              </div>
            </div>
            <div v-if="accountResponse" class="response-section" aria-live="polite">
              <h4>响应结果</h4>
              <div class="response-status" :class="accountResponse.success ? 'success' : 'error'">
                <span>{{ accountResponse.success ? '请求成功' : '请求失败' }}</span>
                <span v-if="accountResponse.status" class="status-code">{{ accountResponse.status }}</span>
              </div>
              <p v-if="accountTarget" class="auth-hint">浏览器会自动跟随 302。最终路径 <code>{{ accountTarget }}</code></p>
              <div class="code-block response-body">
                <pre><code>{{ JSON.stringify(accountResponse.data, null, 2) }}</code></pre>
                <button class="copy-btn" @click="copyToClipboard(JSON.stringify(accountResponse.data, null, 2))">复制</button>
              </div>
            </div>
          </div>
        </div>
        <details class="info-card">
          <summary>操作与请求示例</summary>
          <p>通用会话请求体上限 128 KiB，状态为 unconfigured、configured 或 expired。</p>
          <div class="code-block"><pre><code>{"action":"save","cookie":"&lt;会话&gt;","mobile_cookie":"&lt;微博可选&gt;","targets":"&lt;逗号分隔目标&gt;"}
{"action":"test_search","keyword":"仙逆"}
{"action":"logout"}</code></pre></div>
          <p>专用管理先 GET 获取 hash，再 POST 到最终地址。woniu 上限 8 KiB，其余当前为 128 KiB。HTTP 200 时仍须检查 success。</p>
          <ul class="feature-list">
            <li>通用动作 get_status（可传 summary_only: true）、logout、test_search（传 keyword，woniu 以外支持 max_results）。</li>
            <li>qqpd 和 weibo 使用 refresh_qrcode 获取二维码，用 check_login 查询扫码状态。分别用 set_channels（channels）和 set_user_ids（user_ids）保存搜索目标。</li>
            <li>gying 和 woniu 支持 get_config、update_config（base_url）、login（username、password）。</li>
            <li>gying 遇到图形验证时，可用 captcha_refresh、captcha_submit 或 captcha_cancel，带上最新的 captcha_id。提交还需人工点选生成的 info。</li>
          </ul>
        </details>
      </div>
    </div>

    <!-- 通用说明 -->
    <div v-if="activeTab === 'general'" class="api-section">
      <div class="api-header">
        <h2 class="api-title">通用说明</h2>
      </div>

      <div class="api-content">
        <div class="general-info">
          <div class="info-card">
            <h3>支持的网盘类型</h3>
            <div class="cloud-types">
              <span v-for="type in cloudTypes" :key="type.id" class="cloud-tag">
                {{ type.name }}
                <code>{{ type.id }}</code>
              </span>
            </div>
          </div>

          <div class="info-card">
            <h3>搜索快照</h3>
            <ul class="feature-list">
              <li>可以并发发送 tg 和 all，先展示 tg 快照</li>
              <li>完整快照返回后，迟到的 tg 响应应丢弃</li>
              <li>pending_sources 大于零时，按原参数间隔约 2 秒追更</li>
              <li>设置追更次数上限，换关键词时取消旧请求</li>
              <li>按快照替换结果，避免重复累加</li>
            </ul>
          </div>

          <div class="info-card">
            <h3>错误处理</h3>
            <div class="error-codes">
              <div class="error-item"><span class="error-code">401 / 403</span><span>检查令牌和服务认证开关</span></div>
              <div class="error-item"><span class="error-code">404 / 405</span><span>核对插件注册情况、路径和方法</span></div>
              <div class="error-item"><span class="error-code">409</span><span>上游会话不可用，刷新账号状态</span></div>
              <div class="error-item"><span class="error-code">413 / 415 / 422</span><span>检查请求大小、Content-Type 和字段类型</span></div>
              <div class="error-item">
                <span class="error-code">400</span>
                <span>参数错误 - 关键词不能为空或参数格式错误</span>
              </div>
              <div class="error-item">
                <span class="error-code">500</span>
                <span>服务器错误 - 服务内部错误</span>
              </div>
              <div class="error-item">
                <span class="error-code">503</span>
                <span>服务繁忙时请读取响应体并限制重试次数</span>
              </div>
            </div>
          </div>

          <div class="info-card">
            <h3>使用建议</h3>
            <div class="tips">
              <div class="tip-item">
                <div>
                  <strong>关键词优化：</strong>使用准确的关键词能获得更好的搜索结果
                </div>
              </div>
              <div class="tip-item">
                <div>
                  <strong>缓存利用：</strong>相同搜索会使用缓存，设置refresh=true可强制获取最新数据
                </div>
              </div>
              <div class="tip-item">
                <div>
                  <strong>异步模式：</strong>插件搜索采用异步模式，可能会有延迟返回更多结果
                </div>
              </div>
              <div class="tip-item">
                <div>
                  <strong>参数调优：</strong>根据需要指定来源和网盘类型。并发由服务端调度。
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue';
import axios from 'axios';
import SearchIcon from '@/components/icons/SearchIcon.vue';
import LockIcon from '@/components/icons/LockIcon.vue';
import HeartbeatIcon from '@/components/icons/HeartbeatIcon.vue';
import BookIcon from '@/components/icons/BookIcon.vue';
import LivenessPanel from '@/components/LivenessPanel.vue';
import FilterIcon from '@/components/icons/FilterIcon.vue';
import { supportedDetectionDiskTypes } from '@/utils/linkDetection';

// 当前激活的选项卡
const activeTab = ref('search');

// 选项卡配置
const tabs = [
  { id: 'search', name: '搜索', icon: SearchIcon },
  { id: 'auth', name: '认证', icon: LockIcon },
  { id: 'health', name: '健康检查', icon: HeartbeatIcon },
  { id: 'check', name: '链接检测', icon: FilterIcon },
  { id: 'accounts', name: '账号管理', icon: null },
  { id: 'general', name: '通用说明', icon: BookIcon }
];

// 搜索参数配置
const searchParams = [
  { name: 'kw', type: 'string', required: true, description: '去除首尾空白后须有内容' },
  { name: 'channels', type: 'string[]', required: false, description: '频道名列表，最多 512 项，空时使用默认配置' },
  { name: 'conc', type: 'integer', required: false, description: '兼容字段，并发由服务端调度，可省略' },
  { name: 'refresh', type: 'boolean', required: false, description: '请求重新采集，追更时用 false' },
  { name: 'res', type: 'string', required: false, description: 'merged_by_type 按盘合并（别名 merge），results 返回记录，all 返回两种视图' },
  { name: 'src', type: 'string', required: false, description: '数据来源：all/tg/plugin，默认all' },
  { name: 'plugins', type: 'string[]', required: false, description: '与已启用插件取交集，忽略大小写，空时使用全部可用插件。旧名 imjiaozi 会映射到 quarkres，同时指定只查询一次' },
  { name: 'cloud_types', type: 'string[]', required: false, description: '只限制 merged_by_type，原始记录仍可含其他盘型' },
  { name: 'tags', type: 'boolean', required: false, description: '请求链接级媒体标签，默认 false。GET 使用 true 或 false，POST 使用 JSON 布尔值' },
  { name: 'validity', type: 'string', required: false, description: '默认 all，返回全部链接及其状态。valid_or_unknown 排除失效，valid 仅保留有效' },
  { name: 'ext', type: 'object', required: false, description: 'title_en 只影响使用它的插件及其缓存键。nyaa 和 thepiratebay 用英文名替换关键词，ikantv 同时使用原词和英文名' },
  { name: 'filter', type: 'object', required: false, description: '过滤配置，格式: {"include":["高码","hdr"],"exclude":["预告","抢先"]}\u3002忽略大小写，组内任一命中。合并视图匹配 note，记录视图匹配标题和作品名' }
];

// 搜索响应字段
const searchResponseFields = [
  { name: 'total', type: 'number', description: '过滤后的数量。合并视图统计链接，results 和 all 统计记录，空结果集合可能省略' },
  { name: 'snapshot_revision', type: 'number', description: '各来源修订号之和' },
  { name: 'pending_sources', type: 'number', description: '各来源待完成数之和' },
  { name: 'sources', type: 'object', description: '各来源的 generation、revision、pending 和 state' },
  { name: 'tags_version', type: 'number', description: '媒体标签格式版本。启用并可返回时为 1' },
  { name: 'results', type: 'object[]', description: '搜索结果数组，包含详细信息' },
  { name: 'results[].message_id', type: 'string', description: 'TG消息ID' },
  { name: 'results[].unique_id', type: 'string', description: '全局唯一ID' },
  { name: 'results[].channel', type: 'string', description: '来源频道名称' },
  { name: 'results[].datetime', type: 'string', description: '可选发布时间（ISO 8601）' },
  { name: 'results[].title', type: 'string', description: '消息标题' },
  { name: 'results[].content', type: 'string', description: '消息内容' },
  { name: 'results[].links', type: 'object[]', description: '包含的网盘链接数组' },
  { name: 'results[].links[].type', type: 'string', description: '网盘类型(baidu、quark、aliyun等)' },
  { name: 'results[].links[].url', type: 'string', description: '网盘链接地址' },
  { name: 'results[].links[].password', type: 'string', description: '提取码/密码' },
  { name: 'results[].links[].datetime', type: 'string', description: '链接更新时间（缺失时省略）' },
  { name: 'results[].links[].work_title', type: 'string', description: '可选作品名，一帖多作品时优先展示链接自己的作品名' },
  { name: 'results[].links[].tags', type: 'string[]', description: '该链接文案声明的媒体规格，例如 4K、DV P7、HEVC' },
  { name: 'results[].tags', type: 'string[]', description: '消息标签(可选)' },
  { name: 'results[].images', type: 'string[]', description: '图片链接(可选)' },
  { name: 'merged_by_type', type: 'object', description: '按网盘类型分组的链接' },
  { name: 'merged_by_type.{type}', type: 'object[]', description: '特定网盘类型的链接数组' },
  { name: 'merged_by_type.{type}[].url', type: 'string', description: '网盘链接地址' },
  { name: 'merged_by_type.{type}[].password', type: 'string', description: '提取码/密码' },
  { name: 'merged_by_type.{type}[].note', type: 'string', description: '资源说明/标题' },
  { name: 'merged_by_type.{type}[].datetime', type: 'string', description: '可选 ISO 8601 时间' },
  { name: 'merged_by_type.{type}[].source', type: 'string', description: '数据来源(tg:频道名 或 plugin:插件名)' },
  { name: 'merged_by_type.{type}[].tags', type: 'string[]', description: '该合并项采用的来源链接的媒体标签' },
  { name: 'merged_by_type.{type}[].validity / results[].links[].validity', type: 'object', description: '链接状态为 valid、invalid 或 unknown。缺少有效观测时返回 unknown' },
  { name: 'merged_by_type.{type}[].activity', type: 'object', description: '可选磁力活跃度观测' },
  { name: 'merged_by_type.{type}[].images', type: 'string[]', description: '图片链接(可选)' }
];

// 健康检查响应字段
const healthResponseFields = [
  { name: 'management_plugins / account_session_plugins', type: 'string[]', description: '可用的插件专用管理和通用会话插件 ID' },
  { name: 'magnet_activity_version / magnet_activity_mode', type: 'number / string', description: '可选，支持磁力活跃度时为 1 和 public' },
  { name: 'tg / resources / liveness', type: 'object', description: '频道可达性、缓存与资源指标、来源存活状态' },
  { name: 'status', type: 'string', description: '服务状态，"ok"表示正常' },
  { name: 'plugins_enabled', type: 'boolean', description: '插件是否启用' },
  { name: 'plugin_count', type: 'number', description: '已启用的搜索插件数量' },
  { name: 'plugins', type: 'string[]', description: '已启用的搜索插件列表，账号插件需登录并完成配置后才能参与搜索' },
  { name: 'channels', type: 'string[]', description: '配置的频道列表' },
  { name: 'channels_count', type: 'number', description: '频道数量' },
  { name: 'auth_enabled', type: 'boolean', description: '是否启用认证。健康检查、登录和退出接口公开' }
];

const checkParams = [
  { name: 'items', type: 'object[]', required: true, description: '待检测链接数组，1 至 256 项' },
  { name: 'items[].disk_type', type: 'string', required: true, description: '磁力使用 magnet，主动验链支持的网盘有 ' + Array.from(supportedDetectionDiskTypes).join('、') },
  { name: 'items[].url', type: 'string', required: true, description: '完整分享链接' },
  { name: 'items[].password', type: 'string', required: false, description: '提取码，未拼接进链接时可传' },
  { name: 'items[].source', type: 'string', required: false, description: '磁力使用搜索返回的原始来源' },
  { name: 'items[].magnet_activity / magnet_details / activity_plan', type: 'string / boolean / object', required: false, description: '磁力模式、明细开关及从 status 获取的完整计划' },
  { name: 'proxy_url', type: 'string', required: false, description: '请求根节点的公网代理地址，支持 http://、https://、socks5://、socks5h://' },
  { name: 'proxy', type: 'string', required: false, description: 'proxy_url 的兼容别名；同时传入时以 proxy_url 为准' },
  { name: 'view_token', type: 'string', required: false, description: '兼容字段，可省略' }
];

const checkExamples = {
  status: { results: [{ status: 'unknown' }] },
  links: {
    results: [{
      disk_type: 'quark', url: 'https://pan.quark.cn/s/demo', normalized_url: 'https://pan.quark.cn/s/demo',
      state: 'ok', cache_hit: false, checked_at: 1800000000000, expires_at: 1800086400000,
      validity: { status: 'valid', checked_at: 1800000000000, expires_at: 1800086400000 },
      summary: '链接有效'
    }]
  }
};

const statusResponseFields = [
  { name: 'results', type: 'object[]', description: '查询结果按 items 的输入顺序返回' },
  { name: 'results[].status', type: 'string', description: 'valid、invalid 或 unknown。无观测时为 unknown' },
  { name: 'results[].checked_at / expires_at', type: 'number', description: '观测和有效期限，可省略，Unix 毫秒' },
  { name: 'results[].activity / activity_plan', type: 'object', description: '可选磁力观测与本次查询计划' }
];

const linkResponseFields = [
  { name: 'results', type: 'object[]', description: '检测结果数组' },
  { name: 'results[].disk_type', type: 'string', description: '网盘类型' },
  { name: 'results[].url', type: 'string', description: '原始链接' },
  { name: 'results[].normalized_url', type: 'string', description: '规范化后的链接' },
  { name: 'results[].state', type: 'string', description: '检测状态：ok / bad / locked / unsupported / uncertain' },
  { name: 'results[].validity / activity', type: 'object', description: '统一有效性对象与可选的磁力活跃度观测' },
  { name: 'results[].summary', type: 'string', description: '状态说明' },
  { name: 'results[].cache_hit', type: 'boolean', description: '是否命中缓存' },
  { name: 'results[].checked_at', type: 'number', description: '检测时间戳（毫秒）' },
  { name: 'results[].expires_at', type: 'number', description: '缓存过期时间戳（毫秒）' }
];

// 网盘类型配置
const cloudTypes = [
  { id: 'baidu', name: '百度网盘' },
  { id: 'aliyun', name: '阿里云盘' },
  { id: 'quark', name: '夸克网盘' },
  { id: 'guangya', name: '光鸭云盘' },
  { id: 'tianyi', name: '天翼云盘' },
  { id: 'uc', name: 'UC网盘' },
  { id: 'mobile', name: '移动云盘' },
  { id: '115', name: '115网盘' },
  { id: 'pikpak', name: 'PikPak' },
  { id: 'xunlei', name: '迅雷网盘' },
  { id: '123', name: '123网盘' },
  { id: 'magnet', name: '磁力链接' },
  { id: 'ed2k', name: '电驴链接' }
];

const detectableCloudTypes = cloudTypes.filter((type) =>
  supportedDetectionDiskTypes.has(type.id) || type.id === 'magnet'
);

// 搜索表单数据
const searchMethod = ref('POST');
const defaultSearchForm = () => ({
  kw: '',
  channels: '',
  plugins: '',
  conc: '' as number | string,
  tags: false,
  validity: '',
  refresh: false,
  res: 'merged_by_type',
  src: 'all',
  cloud_types: '',
  ext: '',
  filter: ''
});

const searchForm = ref(defaultSearchForm());

// 加载状态
const searchLoading = ref(false);
const healthLoading = ref(false);
const checkLoading = ref(false);

// 响应数据
const searchResponse = ref<DebugResponse | null>(null);
const healthResponse = ref<any>(null);
const authResponse = ref<DebugResponse | null>(null);
const checkResponse = ref<DebugResponse | null>(null);

// 认证相关状态
const authMethod = ref<'login' | 'verify' | 'logout'>('login');
const authForm = ref({
  username: '',
  password: ''
});

const createCheckItem = () => ({
  disk_type: 'quark',
  url: '',
  password: '',
  source: '',
  magnet_activity: '',
  magnet_details: false,
  activity_plan: ''
});

const checkMethod = ref<'status' | 'links'>('status');
const checkPath = computed(() => '/api/check/' + checkMethod.value);
const checkResponseFields = computed(() => checkMethod.value === 'status' ? statusResponseFields : linkResponseFields);

const checkForm = ref({
  view_token: '',
  proxy_url: '',
  items: [createCheckItem()]
});
const authLoading = ref(false);
const debugToken = ref(''); // 调试获取的token
const authToken = ref(''); // 用户在搜索中手动输入的token
const authEnabled = ref<boolean>(false); // 后端是否启用认证

// 获取当前存储的token（避免在模板中直接访问localStorage）
const storedToken = ref(localStorage.getItem('auth_token'));

// 获取有效的token（按优先级）
const effectiveToken = computed(() => {
  return authToken.value.trim() || debugToken.value || storedToken.value || '';
});

// token状态提示
const tokenStatus = computed(() => {
  if (authToken.value.trim()) return '使用手动令牌';
  if (debugToken.value) return '使用调试令牌';
  if (storedToken.value) return '使用登录令牌';
  if (authEnabled.value) return '请登录或填写令牌';
  return '认证已关闭，可留空';
});

type DebugRequest = { method: 'GET' | 'POST'; url: string; body?: object; authenticated?: boolean };
type DebugResponse = { success: boolean; status: number; data: unknown; target?: string };

function readObject(text: string, field: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    // Use the same validation message for malformed JSON and non-object values.
  }
  throw new Error(field + ' 必须是 JSON 对象');
}

function previewRequest(build: () => DebugRequest) {
  try {
    const { method, url, body, authenticated } = build();
    const lines = [method + ' ' + url];
    if (authenticated && (effectiveToken.value || authEnabled.value)) {
      lines.push('Authorization: Bearer <token>');
    }
    if (body) {
      const hideCredentials = url === '/api/auth/login' || url.startsWith('/api/accounts/') || !url.startsWith('/api/');
      const json = JSON.stringify(body, (key, value) => {
        if (hideCredentials && ['password', 'cookie', 'mobile_cookie'].includes(key)) return '<已隐藏>';
        return value;
      }, 2);
      lines.push('Content-Type: application/json', '', json);
    }
    return lines.join('\n');
  } catch (error) {
    return (error as Error).message;
  }
}

async function sendRequest(build: () => DebugRequest): Promise<DebugResponse> {
  try {
    const { method, url, body, authenticated } = build();
    const token = authenticated ? effectiveToken.value : '';
    const response = await axios.request({
      method, url, data: body,
      headers: token ? { Authorization: 'Bearer ' + token } : undefined
    });
    return {
      success: response.data?.success !== false && response.data?.valid !== false,
      status: response.status,
      data: response.data,
      target: response.request?.responseURL
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      return { success: false, status: error.response?.status ?? 0, data: error.response?.data ?? { message: error.message } };
    }
    return { success: false, status: 0, data: { message: (error as Error).message } };
  }
}

function buildSearchRequest(): DebugRequest {
  const form = searchForm.value;
  const kw = form.kw.trim();
  if (!kw) throw new Error('请输入搜索关键词');

  const body: Record<string, unknown> = { kw, src: form.src, res: form.res };
  for (const key of ['channels', 'plugins', 'cloud_types'] as const) {
    if ((key === 'channels' && form.src === 'plugin') || (key === 'plugins' && form.src === 'tg')) continue;
    const values = form[key].split(',').map(value => value.trim()).filter(Boolean);
    if (key === 'channels' && values.length > 512) throw new Error('频道最多 512 项');
    if (values.length) body[key] = values;
  }
  for (const key of ['ext', 'filter'] as const) {
    if (form[key].trim()) body[key] = readObject(form[key], key);
  }
  if (form.conc !== '') {
    if (!Number.isInteger(form.conc)) throw new Error('conc 必须为整数');
    body.conc = form.conc;
  }
  if (form.refresh) body.refresh = true;
  if (form.tags) body.tags = true;
  if (form.validity) body.validity = form.validity;

  if (searchMethod.value === 'GET') {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(body)) {
      params.set(key, Array.isArray(value) ? value.join(',') : typeof value === 'object' ? JSON.stringify(value) : String(value));
    }
    return { method: 'GET', url: '/api/search?' + params, authenticated: true };
  }
  return { method: 'POST', url: '/api/search', body, authenticated: true };
}

const generateSearchRequest = () => previewRequest(buildSearchRequest);

const testSearchAPI = async () => {
  searchLoading.value = true;
  searchResponse.value = null;
  searchResponse.value = await sendRequest(buildSearchRequest);
  searchLoading.value = false;
};

// 测试健康检查
const testHealthAPI = async () => {
  healthLoading.value = true;
  healthResponse.value = null;

  try {
    const response = await axios.get('/api/health');
    if (response.data && typeof response.data === 'object') updateCapabilities(response.data);
    healthResponse.value = {
      success: true,
      status: response.status,
      data: response.data
    };
  } catch (error: any) {
    healthResponse.value = {
      success: false,
      status: error.response?.status || 0,
      data: error.response?.data || { message: error.message }
    };
  } finally {
    healthLoading.value = false;
  }
};

const addCheckItem = () => {
  checkForm.value.items.push(createCheckItem());
};

const removeCheckItem = (index: number) => {
  if (checkForm.value.items.length <= 1) return;
  checkForm.value.items.splice(index, 1);
};

function buildCheckRequest(): DebugRequest {
  const form = checkForm.value;
  if (form.items.length < 1 || form.items.length > 256) throw new Error('检测项须为 1–256 项');
  const items = form.items.map((item, index) => {
    const url = item.url.trim();
    if (!url) throw new Error('请填写第 ' + (index + 1) + ' 项的链接');
    const result: Record<string, unknown> = { disk_type: item.disk_type, url };
    if (item.password.trim()) result.password = item.password.trim();
    if (item.disk_type === 'magnet') {
      if (item.source.trim()) result.source = item.source.trim();
      if (item.magnet_activity) result.magnet_activity = item.magnet_activity;
      if (item.magnet_details) result.magnet_details = true;
      if (checkMethod.value === 'links' && item.activity_plan.trim()) {
        result.activity_plan = readObject(item.activity_plan, 'activity_plan');
      }
    }
    return result;
  });
  const body: Record<string, unknown> = { items };
  if (form.proxy_url.trim()) body.proxy_url = form.proxy_url.trim();
  if (form.view_token.trim()) body.view_token = form.view_token.trim();
  return { method: 'POST', url: checkPath.value, body, authenticated: true };
}

const generateCheckRequest = () => previewRequest(buildCheckRequest);

const testCheckAPI = async () => {
  checkLoading.value = true;
  checkResponse.value = null;
  checkResponse.value = await sendRequest(buildCheckRequest);
  checkLoading.value = false;
};

// 数据来源变化处理
const onSourceChange = () => {
  // 当切换到仅插件时，清空频道列表
  if (searchForm.value.src === 'plugin') {
    searchForm.value.channels = '';
  }
  // 当切换到仅Telegram时，清空插件列表
  if (searchForm.value.src === 'tg') {
    searchForm.value.plugins = '';
  }
};

// 清空搜索表单
const clearSearchForm = () => {
  searchForm.value = defaultSearchForm();
  searchResponse.value = null;
};

function buildAuthRequest(): DebugRequest {
  const action = authMethod.value;
  if (action === 'login') {
    const { username, password } = authForm.value;
    if (!username.trim() || !password) throw new Error('请输入用户名和密码');
    return { method: 'POST', url: '/api/auth/login', body: { username, password } };
  }
  return { method: 'POST', url: '/api/auth/' + action, authenticated: action === 'verify' };
}

const generateAuthRequest = () => previewRequest(buildAuthRequest);

const testAuthAPI = async () => {
  const action = authMethod.value;
  authLoading.value = true;
  authResponse.value = null;
  const response = await sendRequest(buildAuthRequest);
  authResponse.value = response;
  if (response.success && action === 'login') {
    const data = response.data as { token?: string };
    if (data.token) debugToken.value = data.token;
  }
  if (response.success && action === 'logout') {
    debugToken.value = '';
    authToken.value = '';
  }
  authLoading.value = false;
};

// 清空认证表单
const clearAuthForm = () => {
  authForm.value = {
    username: '',
    password: ''
  };
  authResponse.value = null;
};

const clearCheckForm = () => {
  checkMethod.value = 'status';
  checkForm.value = {
    view_token: '',
    proxy_url: '',
    items: [createCheckItem()]
  };
  checkResponse.value = null;
};

// 加载健康状态并检查认证状态
const managementPlugins = ref<string[]>([]);
const sessionPlugins = ref<string[]>([]);
const accountMode = ref<'list' | 'session' | 'resolve' | 'manage'>('list');
const accountPlugin = ref('');
const accountParam = ref('');
const accountBody = ref('');
const accountResponse = ref<DebugResponse | null>(null);
const accountLoading = ref(false);
const accountPlugins = computed(() => accountMode.value === 'session' ? sessionPlugins.value : managementPlugins.value);
const accountTarget = ref('');

function resetAccountForm() {
  accountPlugin.value = '';
  accountParam.value = '';
  accountTarget.value = '';
  accountResponse.value = null;
  accountBody.value = accountMode.value === 'session'
    ? JSON.stringify({ action: 'test_search', keyword: '仙逆' }, null, 2)
    : JSON.stringify({ action: 'get_status', summary_only: true }, null, 2);
}

function buildAccountRequest(): DebugRequest {
  const mode = accountMode.value;
  if (mode === 'list') return { method: 'GET', url: '/api/accounts', authenticated: true };
  const plugin = accountPlugin.value;
  if (!accountPlugins.value.includes(plugin) || !/^[a-z0-9_]+$/.test(plugin)) throw new Error('请选择已注册的插件');
  const param = accountParam.value.trim();
  if (mode === 'resolve') {
    if (!param || /[\/\\]/.test(param) || param === '.' || param === '..') throw new Error('请填写单个路径段作为标识');
    return { method: 'GET', url: '/' + plugin + '/' + encodeURIComponent(param), authenticated: true };
  }
  if (mode === 'manage' && !/^[a-f0-9]{64}$/i.test(param)) throw new Error('管理地址须使用 64 位十六进制 hash');
  const body = readObject(accountBody.value, '请求体');
  if (typeof body.action !== 'string' || !body.action.trim()) throw new Error('请求体须包含 action');
  const url = mode === 'session' ? '/api/accounts/' + plugin : '/' + plugin + '/' + param;
  return { method: 'POST', url, body, authenticated: true };
}

async function testAccountAPI() {
  const mode = accountMode.value;
  const plugin = accountPlugin.value;
  accountLoading.value = true;
  accountResponse.value = null;
  accountTarget.value = '';
  const response = await sendRequest(buildAccountRequest);
  if (mode === accountMode.value && plugin === accountPlugin.value) {
    accountResponse.value = response;
    if (response.success && mode === 'resolve' && response.target) {
      const path = new URL(response.target, window.location.origin).pathname;
      if (path.startsWith('/' + plugin + '/') && /^[a-f0-9]{64}$/i.test(path.split('/').pop() ?? '')) {
        accountTarget.value = path;
      }
    }
  }
  accountLoading.value = false;
}

function updateCapabilities(data: Record<string, unknown>) {
  authEnabled.value = data.auth_enabled === true;
  managementPlugins.value = Array.isArray(data.management_plugins) ? data.management_plugins.filter((id): id is string => typeof id === 'string') : [];
  sessionPlugins.value = Array.isArray(data.account_session_plugins) ? data.account_session_plugins.filter((id): id is string => typeof id === 'string') : [];
}

const loadHealthStatus = async () => {
  try {
    const response = await axios.get('/api/health');
    if (response.data && typeof response.data === 'object') updateCapabilities(response.data);
  } catch (error) {
    console.error('获取健康状态失败:', error);
  }
};

// 组件加载时获取健康状态
loadHealthStatus();

const copyMessage = ref('');
let copyTimer: ReturnType<typeof setTimeout>;
onUnmounted(() => clearTimeout(copyTimer));

const copyToClipboard = async (text: string) => {
  let success = false;
  
  // 方法1: 尝试使用现代 Clipboard API (需要HTTPS)
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      success = true;
    } catch (err) {
      console.warn('Clipboard API 失败，尝试降级方案:', err);
    }
  }
  
  // 方法2: 降级使用传统 execCommand 方法 (兼容HTTP)
  if (!success) {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      
      success = document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch (err) {
      console.error('复制失败:', err);
    }
  }
  
  copyMessage.value = success ? '已复制' : '复制失败，请手动复制';
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { copyMessage.value = ''; }, 1800);
};
</script>

<style scoped>
.api-docs {
  --line: 1px solid hsl(var(--border));
  --quiet: hsl(var(--muted-foreground));
  --blue: #2563eb;
  --tint: hsl(var(--primary) / 0.08);
  max-width: 1180px;
  margin-inline: auto;
  font-size: 14px;
  line-height: 1.55;
  color: hsl(var(--foreground));
  overflow-wrap: anywhere;
}

.api-tabs, .tab-button, .api-header, .api-methods, .form-actions,
.check-actions, .check-item-head, .auth-input-wrapper, .response-status,
.cloud-types, .cloud-tag, .error-item, .flag-group label {
  display: flex;
  align-items: center;
  gap: 8px;
}

.api-tabs {
  overflow-x: auto;
  scrollbar-width: none;
  gap: 4px;
  padding-bottom: 10px;
}
@media (min-width: 769px) {
  .api-tabs { padding-top: 10px; }
}
.api-tabs::-webkit-scrollbar { display: none; }
.tab-button {
  flex: none;
  padding: 8px 13px;
  border-radius: 7px;
  font-weight: 500;
  color: var(--quiet);
}
.tab-icon :deep(svg) { width: 17px; height: 17px; }
.tab-button:hover, .clear-button:hover, .copy-btn:hover { background: hsl(var(--muted)); }
.tab-button.tab-active { background: var(--tint); color: var(--blue); font-weight: 600; }
.api-docs :is(button, summary) { cursor: pointer; }
.api-docs :is(button, summary):focus-visible { outline: 2px solid var(--blue); outline-offset: -2px; }
.api-docs button:disabled { opacity: 0.6; cursor: wait; }

.api-section {
  background: hsl(var(--card));
  border: var(--line);
  border-radius: 12px;
  padding: 16px 20px;
}
.api-header { flex-wrap: wrap; gap: 12px; }
.api-title { font-size: 17px; font-weight: 650; }
.api-methods { flex-wrap: wrap; gap: 6px; }
.method-badge, .cloud-tag code, .status-code, .error-code {
  padding: 2px 6px;
  border-radius: 4px;
  font: 600 12px/1.5 ui-monospace, monospace;
}
.post { background: var(--tint); color: var(--blue); }
.get, .success { background: #ecfdf5; color: #047857; }
.error, .error-code { background: #fef2f2; color: #b91c1c; }
.endpoint-url, .param-name, .param-type, .form-textarea, .code-block pre {
  font: 13px/1.6 ui-monospace, SFMono-Regular, Consolas, monospace;
}
.api-content, .api-section > .auth-hint, .api-section > details { margin-top: 12px; }
.api-content > * + * { margin-top: 12px; }
.auth-header-form .form-group {
  display: grid;
  align-items: center;
  grid-template-columns: auto minmax(180px, 360px) 1fr;
  gap: 10px;
}
.auth-prefix {
  flex: none;
  white-space: nowrap;
  color: var(--quiet);
}
.auth-input-wrapper { min-width: 0; border: var(--line); padding-left: 10px; border-radius: 6px; }
.auth-input-wrapper .auth-input { flex: 1 1 0; width: auto; border: 0; padding-left: 0; }
.auth-hint, .filter-hint, .field-status, .api-description, .param-type {
  color: var(--quiet);
  font-size: 12px;
}

/* Keep the request editor and its live output in the same reading order on small screens. */
.debug-section {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 10px 22px;
  border-block: var(--line);
  padding-block: 14px;
}
.section-title, .exchange h4, .info-card h3, .info-card h4, summary {
  font-size: 14px;
  font-weight: 600;
}
.debug-section > .section-title, .debug-form { grid-column: 1; }
.exchange { grid-column: 2; grid-row: 1 / span 2; min-width: 0; }
.debug-form, .form-row, .advanced-grid, .check-item-grid, .general-info {
  display: grid;
  gap: 10px 14px;
  min-width: 0;
  align-content: start;
}
.search-form, .check-form, .form-row, .advanced-grid, .check-item-grid, .general-info {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.form-row, .full-row, .form-actions, .check-item-url { grid-column: 1 / -1; }
.form-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
}
.form-input, .form-select, .form-textarea {
  min-width: 0;
  width: 100%;
  padding: 7px 10px;
  border: var(--line);
  border-radius: 6px;
  background: hsl(var(--card));
  font-weight: 400;
}
.form-input, .form-select { height: 36px; }
.form-textarea { min-height: 82px; resize: vertical; }
.form-input:focus, .form-select:focus, .form-textarea:focus, .auth-input-wrapper:focus-within {
  outline: 2px solid hsl(var(--primary) / 0.18);
  border-color: hsl(var(--primary));
}
.auth-input-wrapper .auth-input:focus { outline: none; }
.flag-group { justify-content: center; }
.flag-group label { cursor: pointer; min-height: 25px; }
.form-checkbox { width: 15px; height: 15px; accent-color: var(--blue); }
.form-actions { margin-top: 2px; }
.form-actions button, .check-actions button, .remove-item-button, .copy-btn {
  border: var(--line);
  border-radius: 6px;
  padding: 7px 15px;
  font-size: 13px;
  font-weight: 500;
}
.form-actions .test-button { background: var(--blue); border-color: var(--blue); color: white; }
.test-button:hover { background: #1d4ed8; }
.check-item-card, .general-info .info-card {
  border: var(--line);
  padding: 12px;
  border-radius: 8px;
}
.check-item-card + .check-item-card, .check-actions { margin-top: 8px; }
.check-item-head { justify-content: space-between; margin-bottom: 8px; }
.check-actions { flex-wrap: wrap; }
.check-actions button, .remove-item-button { padding: 4px 9px; color: var(--blue); }
.remove-item-button { color: #b91c1c; }

.exchange h4 { margin-bottom: 10px; }
.response-section { margin-top: 14px; }
.response-section h4, .response-status { display: inline-flex; }
.response-status { margin-left: 8px; padding: 1px 8px; border-radius: 5px; font-size: 12px; }
.code-block {
  position: relative;
  min-width: 0;
  background: #f7f9fc;
  border: var(--line);
  border-radius: 8px;
}
.code-block pre {
  margin: 0;
  padding: 12px;
  max-height: 400px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #263b57;
}
.exchange pre { padding-right: 62px; }
.copy-btn {
  position: absolute;
  top: 6px;
  right: 7px;
  padding: 3px 8px;
  background: hsl(var(--card));
  font-size: 12px;
}
.copy-message {
  position: fixed;
  z-index: 60;
  bottom: 32px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 6px;
  background: hsl(var(--foreground));
  color: hsl(var(--background));
}

summary { padding-block: 5px; }
summary::marker { color: var(--quiet); }
.advanced summary { font-size: 13px; color: var(--blue); }
details[open] > * + *, .info-card > * + * { margin-top: 8px; }
.params-table { border: var(--line); border-radius: 7px; overflow: hidden; }
.param-header, .param-row {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) 52px minmax(0, 3fr);
  gap: 10px;
  font-size: 13px;
  padding: 8px 12px;
}
.response-header, .response-row { grid-template-columns: 2fr 1fr 3fr; }
.param-header { background: hsl(var(--muted)); font-weight: 600; }
.param-row { border-top: var(--line); }
.param-row:hover { background: hsl(var(--background)); }
.param-name, .required { color: var(--blue); }
.general-info, .info-card { font-size: 13px; }
.general-info { align-items: start; }
.cloud-types { flex-wrap: wrap; gap: 6px; }
.cloud-tag { gap: 4px; padding: 3px 6px; background: hsl(var(--muted)); border-radius: 5px; }
.cloud-tag code { color: var(--quiet); }
.error-item, .tip-item, .feature-list li { padding-block: 4px; }
.error-code { flex: none; }
.info-card ol { list-style: decimal; padding-left: 20px; }

@media (max-width: 900px) {
  .debug-section, .general-info { grid-template-columns: minmax(0, 1fr); }
  .exchange { grid-column: 1; grid-row: auto; }
  .auth-header-form .form-group { grid-template-columns: auto minmax(0, 1fr); gap: 4px 8px; }
  .auth-header-form .auth-hint { grid-column: 2; }
}
@media (max-width: 620px) {
  .api-section { padding: 12px; }
  .api-tabs { gap: 2px; }
  .tab-button { padding: 9px 10px; font-size: 13px; }
  .tab-icon { display: none; }
  .form-row, .advanced-grid, .check-item-grid, .check-form { grid-template-columns: minmax(0, 1fr); }
  .search-form { grid-template-columns: minmax(0, 1fr) 90px; }
  .flag-group { flex-direction: row; justify-content: flex-start; flex-wrap: wrap; gap: 12px; }
  .form-actions button { min-height: 40px; flex: 1; }
  .param-header { display: none; }
  .param-row { grid-template-columns: minmax(0, 1fr) auto auto; gap: 4px 10px; }
  .param-header + .param-row { border-top: none; }
  .param-type { max-width: 28vw; }
  .param-desc { grid-column: 1 / -1; }
  .param-required::before { content: '必填 · '; }
  .code-block pre { font-size: 12px; max-height: 320px; }
  .exchange pre { padding: 38px 10px 10px; }
}
</style>
