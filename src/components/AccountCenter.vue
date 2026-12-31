<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import api from '@/api'
import AccountServiceCard from '@/components/AccountServiceCard.vue'
import QQPDIcon from '@/components/icons/QQPDIcon.vue'
import GyingIcon from '@/components/icons/GyingIcon.vue'
import PanlianIcon from '@/components/icons/PanlianIcon.vue'
import WeiboIcon from '@/components/icons/WeiboIcon.vue'
import WoniuIcon from '@/components/icons/WoniuIcon.vue'
import {
  GYING_BASE_URL_STORAGE_KEY,
  getStoredGyingBaseURL
} from '@/utils/gying'

// 定义Props
interface Props {
  managementPlugins: string[]
}

const props = defineProps<Props>()

// 定义事件
const emit = defineEmits<{
  (e: 'navigate', page: 'qqpd' | 'gying' | 'panlian' | 'weibo' | 'woniu'): void
}>()

const gyingBaseURL = ref(getStoredGyingBaseURL())
const services = ['qqpd', 'gying', 'panlian', 'weibo', 'woniu'] as const
type Service = typeof services[number]
interface AccountStatus {
  logged_in: boolean
  status: 'active' | 'expired' | 'pending'
  login_time?: string
  channels?: string[]
  user_ids?: string[]
}

const enabledServices = computed(() => services.filter(name => props.managementPlugins.includes(name)))
const accounts = ref<Partial<Record<Service, AccountStatus[]>>>({})
const statusLabels = ref<Partial<Record<Service, string>>>({})

function savedAccounts(service: Service) {
  const saved = JSON.parse(localStorage.getItem(service + '_users') ?? '[]')
  const users = new Map<string, Pick<AccountStatus, 'channels' | 'user_ids'>>()
  if (Array.isArray(saved)) {
    for (const user of saved) {
      if (typeof user?.hash === 'string' && /^[a-f0-9]{64}$/i.test(user.hash)) {
        users.set(user.hash, { channels: user.channels, user_ids: user.user_ids })
      }
    }
  }
  return users
}

async function loadService(service: Service, signal: AbortSignal) {
  try {
    const saved = savedAccounts(service)
    if (!saved.size) return
    statusLabels.value[service] = '正在确认登录状态'
    const results = await Promise.allSettled(Array.from(saved, async ([hash, user]) => {
      const { data } = await api.post<{ success: boolean, data: AccountStatus }>(
        '/' + service + '/' + hash, { action: 'get_status', summary_only: true }, { baseURL: '/', signal }
      )
      if (!data.success || !data.data) throw new Error('获取账号状态失败')
      return { ...user, ...data.data }
    }))
    if (signal.aborted) return
    const statuses = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
    accounts.value[service] = statuses.filter(status => status.logged_in && status.status === 'active')
    if (statuses.some(status => status.status === 'expired')) {
      statusLabels.value[service] = '登录已失效，请重新登录'
    } else {
      statusLabels.value[service] = statuses.length === saved.size ? '未登录' : '无法确认登录状态'
    }
  } catch {
    if (!signal.aborted) statusLabels.value[service] = '无法确认登录状态'
  }
}

function statusText(service: Service) {
  const users = accounts.value[service] ?? []
  if (service === 'qqpd' || service === 'weibo') {
    const field = service === 'qqpd' ? 'channels' : 'user_ids'
    const count = users.reduce((total, user) => total + (user[field]?.length ?? 0), 0)
    return count ? '配置了 ' + count + (service === 'qqpd' ? ' 个频道' : ' 个用户ID') : ''
  }
  const latest = Math.max(...users.map(user => Date.parse(user.login_time ?? '')).filter(Number.isFinite))
  return Number.isFinite(latest) ? '最近登录: ' + new Date(latest).toLocaleDateString('zh-CN') : ''
}

let refresh: AbortController | undefined
function loadAccountsStatus() {
  refresh?.abort()
  refresh = new AbortController()
  accounts.value = {}
  statusLabels.value = {}
  for (const service of enabledServices.value) void loadService(service, refresh.signal)
}

function handleStorageChange(event: StorageEvent) {
  if (event.key === null || event.key === GYING_BASE_URL_STORAGE_KEY) gyingBaseURL.value = getStoredGyingBaseURL()
  if (event.key === null || enabledServices.value.some(service => event.key === service + '_users')) {
    loadAccountsStatus()
  }
}

watch(enabledServices, loadAccountsStatus, { immediate: true })
onMounted(() => window.addEventListener('storage', handleStorageChange))
onUnmounted(() => {
  refresh?.abort()
  window.removeEventListener('storage', handleStorageChange)
})

// 导航到服务管理页面
const navigateToService = (service: Service) => {
  emit('navigate', service)
}
</script>

<template>
  <div class="account-center">
    <!-- 服务卡片列表 -->
    <div class="services-section">
      <h2 class="section-title">服务列表</h2>
      
      <div class="service-grid">
        <!-- QQ频道卡片 -->
        <AccountServiceCard
          :icon-component="QQPDIcon"
          name="QQ频道"
          description="扫码登录，配置频道列表搜索资源"
          :account-count="accounts.qqpd?.length ?? 0"
          :empty-status="statusLabels.qqpd"
          :enabled="enabledServices.includes('qqpd')"
          :status-text="statusText('qqpd')"
          external-link="https://pd.qq.com/"
          @manage="navigateToService('qqpd')"
        />
        
        <!-- 观影卡片 -->
        <AccountServiceCard
          :icon-component="GyingIcon"
          name="观影"
          description="用户名密码登录，搜索影视资源"
          :account-count="accounts.gying?.length ?? 0"
          :empty-status="statusLabels.gying"
          :enabled="enabledServices.includes('gying')"
          :status-text="statusText('gying')"
          :external-link="gyingBaseURL"
          @manage="navigateToService('gying')"
        />

        <AccountServiceCard
          :icon-component="PanlianIcon"
          name="盘链"
          description="用户名密码登录，验证盘链搜索与网盘链接抓取"
          :account-count="accounts.panlian?.length ?? 0"
          :empty-status="statusLabels.panlian"
          :enabled="enabledServices.includes('panlian')"
          :status-text="statusText('panlian')"
          external-link="https://pinglian.lol/"
          @manage="navigateToService('panlian')"
        />
        
        <!-- 蜗牛卡片 -->
        <AccountServiceCard
          :icon-component="WoniuIcon"
          name="蜗牛"
          :account-count="accounts.woniu?.length ?? 0"
          :empty-status="statusLabels.woniu"
          :enabled="enabledServices.includes('woniu')"
          :status-text="statusText('woniu')"
          external-link="https://wn4k.com/"
          @manage="navigateToService('woniu')"
        />

        <!-- 微博卡片 -->
        <AccountServiceCard
          :icon-component="WeiboIcon"
          name="微博"
          description="扫码登录，配置用户ID列表搜索资源"
          :account-count="accounts.weibo?.length ?? 0"
          :empty-status="statusLabels.weibo"
          :enabled="enabledServices.includes('weibo')"
          :status-text="statusText('weibo')"
          external-link="https://weibo.com/"
          @manage="navigateToService('weibo')"
        />
      </div>
      
      <!-- 提示信息 -->
      <div v-if="!enabledServices.length" class="empty-state">
        <svg class="empty-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"/>
        </svg>
        <p class="empty-text">后端未启用任何需要登录的服务</p>
        <p class="empty-hint">请在后端配置中启用 qqpd、gying、panlian、weibo 或 woniu 插件</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.account-center {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 1rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: hsl(var(--foreground));
  margin: 0 0 1.25rem 0;
}

.service-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 1.25rem;
}

/* 空状态 */
.empty-state {
  text-align: center;
  padding: 3rem 1rem;
  background: hsl(var(--muted) / 0.3);
  border-radius: 12px;
  margin-bottom: 1.5rem;
}

.empty-icon {
  width: 4rem;
  height: 4rem;
  color: hsl(var(--muted-foreground));
  opacity: 0.5;
  margin: 0 auto 1rem;
}

.empty-text {
  font-size: 1rem;
  color: hsl(var(--foreground));
  margin: 0 0 0.5rem 0;
}

.empty-hint {
  font-size: 0.875rem;
  color: hsl(var(--muted-foreground));
  margin: 0;
}

/* 响应式 */
@media (max-width: 768px) {
  .service-grid {
    grid-template-columns: 1fr;
  }
}

/* 页面动画 */
.account-center {
  animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
