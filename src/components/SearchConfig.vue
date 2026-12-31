<script setup lang="ts">
import { ref, nextTick, onMounted, onUnmounted, computed, watch } from 'vue';
import { type HealthStatus } from '@/api';
import type { DetectionSettings } from '@/types';
import { getDefaultDetectionSettings, loadDetectionSettings, persistDetectionSettings } from '@/utils/linkDetection';

import QQPDManager from '@/components/QQPDManager.vue';
import AccountCenter from '@/components/AccountCenter.vue';
import GyingManager from '@/components/GyingManager.vue';
import PanlianManager from '@/components/PanlianManager.vue';
import WeiboManager from '@/components/WeiboManager.vue';
import WoniuManager from '@/components/WoniuManager.vue';

const emit = defineEmits<{ 'session-change': [] }>();
const managers = {
  qqpd: QQPDManager,
  gying: GyingManager,
  panlian: PanlianManager,
  weibo: WeiboManager,
  woniu: WoniuManager,
};
type AccountService = keyof typeof managers;
const activeService = ref<AccountService | null>(null);

// 接收后端健康状态作为 props
const props = defineProps<{
  backendHealth: HealthStatus | null;
}>();

// 网盘类型配置
const diskTypes = [
  { id: 'baidu', name: '百度', color: '#2932e1' },
  { id: 'aliyun', name: '阿里', color: '#ff6a00' },
  { id: 'quark', name: '夸克', color: '#1890ff' },
  { id: 'guangya', name: '光鸭', color: '#0ea5a3' },
  { id: 'tianyi', name: '天翼', color: '#0066cc' },
  { id: '115', name: '115', color: '#02a7f0' },
  { id: 'xunlei', name: '迅雷', color: '#0090ff' },
  { id: 'uc', name: 'UC', color: '#ff6600' },
  { id: 'mobile', name: '移动', color: '#0080ff' },
  { id: 'pikpak', name: 'PikPak', color: '#ff4785' },
  { id: '123', name: '123', color: '#00b96b' },
  { id: 'magnet', name: '磁力', color: '#722ed1' },
  { id: 'ed2k', name: '电驴', color: '#fa8c16' }
];

const normalizeSavedDiskTypes = (savedTypes: string[]) => {
  const currentTypeIds = new Set(diskTypes.map((item) => item.id));
  return savedTypes.filter((type) => currentTypeIds.has(type));
};

// 状态数据（使用传入的 props）
const healthData = ref<HealthStatus | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

// 配置状态
const selectedChannels = ref<string[]>([]);
const pluginSelection = ref<string[] | null>(null);
const selectedDiskTypes = ref<string[]>([]);
const customChannels = ref<string[]>([]);

// 新增频道输入
const newChannelInput = ref('');
const showChannelInput = ref(false);

// 保存状态提示
const saveSuccess = ref(false);
const saveTimeout = ref<number | null>(null);

// 导出模态框
const showExportModal = ref(false);

// Tab状态
const activeTab = ref<'channels' | 'plugins' | 'diskTypes' | 'detection' | 'accounts'>('channels');
const detectionSettings = ref<DetectionSettings>(loadDetectionSettings());

// 计算属性
const allChannels = computed(() => {
  if (!healthData.value) return [];
  return [...healthData.value.channels, ...customChannels.value];
});

const availablePlugins = computed(() => healthData.value?.plugins ?? []);
const selectedPlugins = computed(() => {
  if (pluginSelection.value === null) return availablePlugins.value;
  const selected = new Set(pluginSelection.value);
  return availablePlugins.value.filter(plugin => selected.has(plugin));
});

const accountPlugins = computed(() => {
  const supported = props.backendHealth?.management_plugins ?? availablePlugins.value;
  return supported.filter((name): name is AccountService => {
    if (!Object.prototype.hasOwnProperty.call(managers, name)) return false;
    // 需要先登录才能出现在搜索插件列表中的服务，保留登录入口。
    return !availablePlugins.value.includes(name) || selectedPlugins.value.includes(name);
  });
});

watch([activeTab, accountPlugins], ([tab, plugins]) => {
  if (tab === 'accounts' && !plugins.length) activeTab.value = 'plugins';
  if (tab !== 'accounts' || (activeService.value && !plugins.includes(activeService.value))) {
    activeService.value = null;
  }
});

// 初始化健康状态（从 props 获取，不再调用 API）
const initHealth = () => {
  loading.value = true;
  error.value = null;
  
  if (props.backendHealth) {
    healthData.value = props.backendHealth;
    loading.value = false;
  } else {
    error.value = '获取状态失败';
    loading.value = false;
  }
};

// 监听 props 变化
watch(() => props.backendHealth, () => {
  initHealth();
}, { immediate: true });

// 加载配置
const loadConfig = () => {
  try {
    const savedChannels = localStorage.getItem('pansou_channels');
    const savedPlugins = localStorage.getItem('pansou_plugins');
    const savedDiskTypes = localStorage.getItem('pansou_disk_types');
    const savedCustomChannels = localStorage.getItem('pansou_custom_channels');

    if (savedChannels) {
      selectedChannels.value = JSON.parse(savedChannels);
    } else if (healthData.value) {
      // 默认选中所有官方频道
      selectedChannels.value = [...healthData.value.channels];
    }

    if (savedPlugins) {
      const saved = JSON.parse(savedPlugins);
      if (Array.isArray(saved)) pluginSelection.value = saved;
    }

    if (savedDiskTypes) {
      selectedDiskTypes.value = normalizeSavedDiskTypes(JSON.parse(savedDiskTypes));
    } else {
      // 默认选中所有网盘类型
      selectedDiskTypes.value = diskTypes.map(d => d.id);
    }

    if (savedCustomChannels) {
      customChannels.value = JSON.parse(savedCustomChannels);
    }
  } catch (err) {
    console.error('加载配置失败:', err);
  }
};

// 保存配置
const saveConfig = () => {
  try {
    localStorage.setItem('pansou_channels', JSON.stringify(selectedChannels.value));
    localStorage.setItem('pansou_plugins', JSON.stringify(selectedPlugins.value));
    localStorage.setItem('pansou_disk_types', JSON.stringify(selectedDiskTypes.value));
    localStorage.setItem('pansou_custom_channels', JSON.stringify(customChannels.value));
    persistDetectionSettings(detectionSettings.value);

    // 显示保存成功提示
    saveSuccess.value = true;
    if (saveTimeout.value) {
      clearTimeout(saveTimeout.value);
    }
    saveTimeout.value = window.setTimeout(() => {
      saveSuccess.value = false;
    }, 2000);
    
    // 通知其他组件更新配置
    window.dispatchEvent(new CustomEvent('config:saved'));
  } catch (err) {
    console.error('保存配置失败:', err);
    alert('保存配置失败，请重试');
  }
};

// 频道管理
const toggleChannel = (channel: string) => {
  const index = selectedChannels.value.indexOf(channel);
  if (index > -1) {
    selectedChannels.value.splice(index, 1);
  } else {
    selectedChannels.value.push(channel);
  }
};

const addChannel = () => {
  const channel = newChannelInput.value.trim();
  if (!channel) {
    alert('请输入频道名称');
    return;
  }
  
  if (allChannels.value.includes(channel)) {
    alert('频道已存在');
    return;
  }
  
  customChannels.value.push(channel);
  selectedChannels.value.push(channel);
  newChannelInput.value = '';
  showChannelInput.value = false;
};

const removeChannel = (channel: string) => {
  // 只能删除自定义频道
  if (!customChannels.value.includes(channel)) {
    return;
  }
  
  if (confirm(`确定要删除频道"${channel}"吗？`)) {
    const customIndex = customChannels.value.indexOf(channel);
    if (customIndex > -1) {
      customChannels.value.splice(customIndex, 1);
    }
    
    const selectedIndex = selectedChannels.value.indexOf(channel);
    if (selectedIndex > -1) {
      selectedChannels.value.splice(selectedIndex, 1);
    }
  }
};

const toggleAllChannels = () => {
  if (selectedChannels.value.length === allChannels.value.length) {
    selectedChannels.value = [];
  } else {
    selectedChannels.value = [...allChannels.value];
  }
};

// 插件管理
const togglePlugin = (plugin: string) => {
  pluginSelection.value = selectedPlugins.value.includes(plugin)
    ? selectedPlugins.value.filter(name => name !== plugin)
    : [...selectedPlugins.value, plugin];
};

const toggleAllPlugins = () => {
  pluginSelection.value = selectedPlugins.value.length === availablePlugins.value.length ? [] : null;
};

// 网盘类型管理
const toggleDiskType = (type: string) => {
  const index = selectedDiskTypes.value.indexOf(type);
  if (index > -1) {
    selectedDiskTypes.value.splice(index, 1);
  } else {
    selectedDiskTypes.value.push(type);
  }
};

const toggleAllDiskTypes = () => {
  if (selectedDiskTypes.value.length === diskTypes.length) {
    selectedDiskTypes.value = [];
  } else {
    selectedDiskTypes.value = diskTypes.map(d => d.id);
  }
};

// 重置为默认配置
const resetToDefault = () => {
  if (confirm('确定要重置为默认配置吗？这将清除所有自定义设置。')) {
    if (healthData.value) {
      selectedChannels.value = [...healthData.value.channels];
      pluginSelection.value = null;
      selectedDiskTypes.value = diskTypes.map(d => d.id);
      customChannels.value = [];
      detectionSettings.value = getDefaultDetectionSettings();
      saveConfig();
    }
  }
};

// 判断是否为自定义频道
const isCustomChannel = (channel: string) => {
  return customChannels.value.includes(channel);
};

const tabs = computed(() => [
  { id: 'channels', label: 'TG 频道', count: selectedChannels.value.length, icon: 'M21 3 3 10l7 3 3 8 8-18ZM10 13 21 3' },
  { id: 'plugins', label: '搜索插件', count: selectedPlugins.value.length, icon: 'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0ZM12 18v3' },
  { id: 'diskTypes', label: '网盘类型', count: selectedDiskTypes.value.length, icon: 'M7 19a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8Z' },
  { id: 'detection', label: '链接检测', icon: 'M12 3 4 6v5q0 7 8 10 8-3 8-10V6ZM9 12l2 2 4-4' },
  { id: 'accounts', label: '账号', icon: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2' },
] as const);

const selection = computed(() => {
  switch (activeTab.value) {
    case 'channels':
      return {
        items: allChannels.value.map(id => ({ id, name: id })), selected: selectedChannels.value,
        toggle: toggleChannel, toggleAll: toggleAllChannels,
      };
    case 'plugins':
      return {
        items: availablePlugins.value.map(id => ({ id, name: id })), selected: selectedPlugins.value,
        toggle: togglePlugin, toggleAll: toggleAllPlugins,
      };
    case 'diskTypes':
      return { items: diskTypes, selected: selectedDiskTypes.value, toggle: toggleDiskType, toggleAll: toggleAllDiskTypes };
    default:
      return null;
  }
});

const channelInput = ref<HTMLInputElement>();
async function toggleChannelInput() {
  showChannelInput.value = !showChannelInput.value;
  await nextTick();
  channelInput.value?.focus();
}

// 导出配置
const getExportData = () => {
  // 获取插件列表
  const plugins = selectedPlugins.value.join(',');
  
  // 获取TG频道列表
  const channels = selectedChannels.value.join(',');
  
  return {
    plugins,
    channels
  };
};

const openExportModal = () => {
  showExportModal.value = true;
};

const closeExportModal = () => {
  showExportModal.value = false;
};

// 复制到剪贴板的通用函数（支持降级）
const copyToClipboard = async (text: string, successMessage: string = '已复制到剪贴板！') => {
  try {
    // 尝试使用现代 Clipboard API
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      alert(successMessage);
      return true;
    }
    
    // 降级使用传统方法
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const success = document.execCommand('copy');
    document.body.removeChild(textarea);
    
    if (success) {
      alert(successMessage);
      return true;
    } else {
      alert('复制失败，请手动复制');
      return false;
    }
  } catch (error) {
    console.error('复制失败:', error);
    alert('复制失败，请手动复制');
    return false;
  }
};

// 复制插件配置
const copyPluginsConfig = async () => {
  const data = getExportData();
  const content = data.plugins ? `export ENABLED_PLUGINS=${data.plugins}` : 'export ENABLED_PLUGINS=';
  await copyToClipboard(content, '插件配置已复制！');
};

// 复制TG频道配置
const copyChannelsConfig = async () => {
  const data = getExportData();
  const content = data.channels ? `export CHANNELS=${data.channels}` : 'export CHANNELS=';
  await copyToClipboard(content, 'TG频道配置已复制！');
};

function syncPluginSelection(event: StorageEvent) {
  if (event.key !== 'pansou_plugins') return;
  try {
    const saved = event.newValue && JSON.parse(event.newValue);
    pluginSelection.value = Array.isArray(saved) ? saved : null;
  } catch {
    pluginSelection.value = null;
  }
}

onUnmounted(() => window.removeEventListener('storage', syncPluginSelection));

// 组件挂载
onMounted(() => {
  initHealth();
  loadConfig();
  window.addEventListener('storage', syncPluginSelection);
  detectionSettings.value = loadDetectionSettings();
});
</script>

<template>
  <div class="config-container">
    <!-- 加载状态 -->
    <div v-if="loading" class="loading-state">
      <div class="loading-spinner"></div>
      <p>加载配置中...</p>
    </div>

    <!-- 错误状态 -->
    <div v-else-if="error" class="error-state">
      <h3>加载失败</h3>
      <p>{{ error }}</p>
      <button @click="initHealth" class="retry-btn">重试</button>
    </div>

    <!-- 配置内容 -->
    <div v-else class="config-content">
      <div class="tabs-nav" role="group" aria-label="配置分类">
        <template v-for="tab in tabs" :key="tab.id">
          <button
            v-if="tab.id !== 'accounts' || accountPlugins.length"
            class="tab-button"
            :aria-pressed="activeTab === tab.id"
            @click="activeTab = tab.id"
          >
            <svg class="action-icon" aria-hidden="true" viewBox="0 0 24 24"><path :d="tab.icon" /></svg>
            {{ tab.label }}
            <span v-if="'count' in tab" class="tab-count">{{ tab.count }}</span>
            <span v-if="tab.id === 'detection'" class="status-dot" :class="{ enabled: detectionSettings.enabled }">
              <span class="sr-only">{{ detectionSettings.enabled ? '已开启' : '已关闭' }}</span>
            </span>
          </button>
        </template>
      </div>

      <div v-if="activeTab === 'accounts' && accountPlugins.length" class="account-pane">
        <component
          v-if="activeService"
          :is="managers[activeService]"
          class="service-manager"
          @back-to-center="activeService = null"
          @session-change="emit('session-change')"
        />
        <AccountCenter v-else :management-plugins="accountPlugins" @navigate="activeService = $event" />
      </div>
      <template v-else-if="selection">
        <div class="pane-header">
          <span class="selected-count" aria-live="polite">
            已选 <strong>{{ selection.selected.length }}</strong> / {{ selection.items.length }}
          </span>
          <button class="action-btn" :disabled="!selection.items.length" @click="selection.toggleAll()">
            {{ selection.items.length && selection.selected.length === selection.items.length ? '取消全选' : '全选' }}
          </button>
          <button v-if="activeTab === 'channels'" class="action-btn add-btn" :aria-expanded="showChannelInput" @click="toggleChannelInput">
            <svg class="action-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14" /></svg>
            添加频道
          </button>
        </div>
        <form v-if="activeTab === 'channels' && showChannelInput" class="add-input-group" @submit.prevent="addChannel" @keydown.esc="showChannelInput = false">
          <input ref="channelInput" v-model="newChannelInput" aria-label="TG 频道名称" placeholder="频道名称，如 tgsearchers3" />
          <button type="submit" class="action-btn add-btn">添加</button>
          <button type="button" class="action-btn" @click="showChannelInput = false; newChannelInput = ''">取消</button>
        </form>
        <div v-if="selection.items.length" :key="activeTab" class="items-grid" :class="activeTab">
          <div v-for="item in selection.items" :key="item.id" class="item-card">
            <label>
              <input type="checkbox" :checked="selection.selected.includes(item.id)" @change="selection.toggle(item.id)" />
              <span class="item-name">{{ item.name }}</span>
              <span v-if="activeTab === 'channels' && isCustomChannel(item.id)" class="custom-badge">自定义</span>
            </label>
            <button
              v-if="activeTab === 'channels' && isCustomChannel(item.id)"
              class="delete-btn"
              :aria-label="'删除频道 ' + item.name"
              title="删除频道"
              @click="removeChannel(item.id)"
            >
              <svg class="action-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        </div>
        <p v-else class="empty-state">{{ activeTab === 'channels' ? '暂无频道，可添加自定义频道' : '暂无可用插件' }}</p>
      </template>
      <label v-else class="detection-card">
        <span>
          <strong>自动检测链接</strong>
          <span class="detection-description">仅检测当前网盘分类下屏幕可见的网盘和磁力链接。</span>
        </span>
        <input v-model="detectionSettings.enabled" type="checkbox" role="switch" aria-label="自动检测链接" />
      </label>

      <!-- 底部操作栏 -->
      <div v-if="activeTab !== 'accounts'" class="action-bar">
        <button @click="openExportModal" class="export-btn">
          <svg class="action-icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" />
          </svg>
          导出配置
        </button>
        <button @click="resetToDefault" class="reset-btn">
          <svg class="action-icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M9 3 5 7l4 4M5 7h8a7 7 0 1 1-7 7" />
          </svg>
          重置默认
        </button>
        <button @click="saveConfig" class="save-btn" :class="{ 'success': saveSuccess }">
          <svg v-if="!saveSuccess" class="action-icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v6h8V3M7 21v-8h10v8" />
          </svg>
          <span v-if="saveSuccess">✓ 已保存</span>
          <span v-else>保存配置</span>
        </button>
      </div>
    </div>

    <!-- 导出模态框 -->
    <Teleport to="body">
      <Transition name="modal-fade">
        <div v-if="showExportModal" class="modal-overlay" @click="closeExportModal">
          <div class="modal-content" role="dialog" aria-modal="true" aria-label="导出配置" @click.stop>
            <div class="modal-header">
              <h2 class="modal-title">导出配置</h2>
              <button @click="closeExportModal" class="modal-close" aria-label="关闭">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
              </button>
            </div>
            
            <div class="modal-body">
              <div class="export-info">
                <a 
                  href="https://github.com/fish2018/pansou/issues/4" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  class="github-link"
                >
                  查看更多 TG 频道、QQ 频道和搜索插件配置 ↗
                </a>
              </div>
              
              <!-- 插件配置区域 -->
              <div class="export-section">
                <div class="section-header">
                  <h3 class="section-title">
                    搜索插件配置
                  </h3>
                  <button @click="copyPluginsConfig" class="copy-section-btn">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                    <span>复制</span>
                  </button>
                </div>
                <div class="export-content">
                  <pre class="export-code">{{ (() => {
                    const data = getExportData();
                    return data.plugins ? `export ENABLED_PLUGINS=${data.plugins}` : 'export ENABLED_PLUGINS=';
                  })() }}</pre>
                </div>
              </div>
              
              <!-- TG频道配置区域 -->
              <div class="export-section">
                <div class="section-header">
                  <h3 class="section-title">
                    TG频道配置
                  </h3>
                  <button @click="copyChannelsConfig" class="copy-section-btn">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                    <span>复制</span>
                  </button>
                </div>
                <div class="export-content">
                  <pre class="export-code">{{ (() => {
                    const data = getExportData();
                    return data.channels ? `export CHANNELS=${data.channels}` : 'export CHANNELS=';
                  })() }}</pre>
                </div>
              </div>
            </div>
            
            <div class="modal-footer">
              <button @click="closeExportModal" class="modal-close-btn-footer">
                关闭
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.config-container, .modal-content {
  --line: 1px solid hsl(var(--border));
  --quiet: hsl(var(--muted-foreground));
  --blue: #2563eb;
  --tint: hsl(var(--primary) / .08);
  --inset: 18px;
  font-size: 14px;
  color: hsl(var(--foreground));
}
.config-container { max-width: 1180px; margin-inline: auto; padding-top: 10px; }
.config-content, .modal-content {
  border: var(--line);
  border-radius: 12px;
  background: hsl(var(--card));
}
.loading-state, .error-state, .empty-state { padding: 32px 12px; text-align: center; color: var(--quiet); }
.error-state h3 { color: hsl(var(--foreground)); font-weight: 600; }
.retry-btn { color: var(--blue); margin-top: 10px; }
.tabs-nav, .pane-header, .add-input-group, .action-bar, .detection-card,
.modal-header, .section-header, .item-card, .item-card label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.config-content button, .modal-content button {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  white-space: nowrap;
  font-weight: 500;
  border-radius: 7px;
  padding: 6px 12px;
  transition: background-color .15s, color .15s;
}
.config-container :is(input, button):focus-visible, .modal-content button:focus-visible {
  outline: 2px solid var(--blue);
  outline-offset: 1px;
}
.action-icon {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tabs-nav {
  gap: 4px;
  border-bottom: var(--line);
  padding: 10px 12px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.tabs-nav::-webkit-scrollbar { display: none; }
.tabs-nav .tab-button { flex: none; min-height: 38px; color: var(--quiet); }
.tab-button:hover, .action-btn:hover, .reset-btn:hover, .export-btn:hover,
.modal-content button:hover { background: hsl(var(--muted)); }
.tab-button[aria-pressed=true], .add-btn { color: var(--blue); background: var(--tint); }
.tabs-nav .tab-button[aria-pressed=true] { font-weight: 600; }
.tab-count {
  min-width: 22px;
  padding-inline: 6px;
  font-weight: 600;
  font-size: 12px;
  line-height: 20px;
  background: hsl(var(--muted));
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}
[aria-pressed=true] .tab-count, .add-btn:hover { background: hsl(var(--primary) / .14); }
.status-dot { width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; }
.status-dot.enabled { background: #059669; }
.pane-header, .add-input-group { padding: 14px var(--inset) 12px; flex-wrap: wrap; }
.selected-count { margin-right: auto; color: var(--quiet); font-variant-numeric: tabular-nums; }
.selected-count strong { color: hsl(var(--foreground)); }
.action-btn:not(.add-btn), .export-btn, .reset-btn, .copy-section-btn { border: var(--line); }
.action-btn:disabled { opacity: .5; }
.add-input-group { padding-top: 0; }
.add-input-group input {
  flex: 1;
  min-width: 0;
  max-width: 420px;
  height: 36px;
  padding-inline: 10px;
  border: var(--line);
  border-radius: 7px;
  background: hsl(var(--background));
}
.items-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr));
  gap: 8px;
  padding: 2px var(--inset) 16px;
  max-height: max(210px, calc(100dvh - 320px));
  overflow-y: auto;
  scrollbar-width: thin;
}
.channels { grid-template-columns: repeat(auto-fill, minmax(min(100%, 205px), 1fr)); }
.item-card { gap: 0; border: var(--line); border-radius: 8px; font-size: 13px; }
.item-card:has(:checked) { background: hsl(var(--primary) / .045); border-color: hsl(var(--primary) / .24); }
.item-card:hover { border-color: hsl(var(--primary) / .65); }
.item-card label { flex: 1; min-width: 0; min-height: 40px; align-self: stretch; padding: 7px 10px; cursor: pointer; }
.item-card input { width: 16px; height: 16px; flex: none; accent-color: var(--blue); cursor: pointer; }
.item-name { overflow-wrap: anywhere; }
.custom-badge { margin-left: auto; font-size: 11px; color: var(--quiet); white-space: nowrap; }
.item-card .delete-btn { padding: 6px; margin-right: 2px; color: var(--quiet); }
.delete-btn:hover { color: #dc2626; background: #fef2f2; }
.detection-card { padding: 20px var(--inset); justify-content: space-between; cursor: pointer; }
.detection-description { display: block; color: var(--quiet); font-size: 13px; margin-top: 4px; }
.detection-card input {
  appearance: none;
  flex: none;
  width: 40px;
  height: 24px;
  background: #94a3b8;
  border-radius: 14px;
  cursor: pointer;
  padding: 3px;
}
.detection-card input::before {
  content: '';
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: white;
  transition: transform .15s;
}
.detection-card input:checked { background: var(--blue); }
.detection-card input:checked::before { transform: translateX(16px); }
.action-bar { padding: 12px var(--inset); border-top: var(--line); }
.export-btn { margin-right: auto; }
.save-btn { background: var(--blue); color: white; min-width: 108px; }
.save-btn:hover { background: #1d4ed8; }
.save-btn.success { background: #047857; }
.account-pane { padding: var(--inset); }
.account-pane .service-manager { padding: 0; }
.account-pane :deep(.back-button) { margin-bottom: 10px; }
.account-pane :deep(.header-section) { margin-bottom: 16px; }
.account-pane :deep(.header-section h1) { font-size: 18px; line-height: 1.5; margin-bottom: 2px; }
.account-pane :deep(.header-section p) { font-size: 13px; }
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
  padding: 14px;
  background: rgb(15 23 42 / .42);
}
.modal-content { width: min(660px, 100%); min-width: 0; max-height: 90dvh; overflow: auto; }
.modal-header, .section-header { justify-content: space-between; }
.modal-header { padding: 10px var(--inset); border-bottom: var(--line); }
.modal-title { font-size: 17px; font-weight: 600; }
.modal-header .modal-close { padding: 6px; color: var(--quiet); }
.modal-body { padding: var(--inset); }
.github-link { color: var(--blue); font-size: 13px; }
.github-link:hover { text-decoration: underline; }
.export-section { margin-top: 14px; }
.section-title { font-weight: 600; }
.export-code {
  margin-top: 6px;
  padding: 12px;
  border-radius: 7px;
  background: hsl(var(--muted));
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 12px;
  max-height: 24dvh;
  overflow: auto;
}
.modal-footer { text-align: right; padding: 0 var(--inset) 12px; }
.modal-close-btn-footer { color: var(--blue); }
@media (max-width: 768px) {
  .config-container, .modal-content { --inset: 12px; font-size: 13px; }
  .config-container { padding-top: 0; }
  .tabs-nav { padding: 8px; gap: 2px; }
  .tabs-nav .tab-button { padding-inline: 9px; gap: 5px; }
  .pane-header, .add-input-group { gap: 6px; }
  .config-content .action-btn { min-height: 38px; padding-inline: 8px; }
  .items-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; max-height: max(180px, calc(100dvh - 350px)); }
  .item-card label { min-height: 44px; padding: 6px 8px; gap: 6px; }
  .item-card:has(.custom-badge) { grid-column: 1 / -1; }
  .action-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .action-bar button { min-height: 42px; min-width: 0; padding: 6px 2px; margin: 0; }
  .add-input-group input { font-size: 16px; }
}
@media (max-width: 390px) {
  .action-bar .action-icon, .add-btn .action-icon { display: none; }
}
</style>
