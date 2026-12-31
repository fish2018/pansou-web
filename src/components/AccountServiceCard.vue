<script setup lang="ts">
import type { Component } from 'vue'

// 定义Props
interface Props {
  iconComponent?: Component
  iconEmoji?: string
  name: string
  description?: string
  accountCount: number
  emptyStatus?: string
  enabled: boolean
  statusText?: string
  externalLink?: string  // 新增：外部链接
}

defineProps<Props>()

// 定义事件
const emit = defineEmits<{
  (e: 'manage'): void
}>()

</script>

<template>
  <article v-if="enabled" class="service-card">
    <div class="service-icon">
      <component v-if="iconComponent" :is="iconComponent" :size="32" />
      <span v-else-if="iconEmoji">{{ iconEmoji }}</span>
    </div>
    <div class="service-info">
      <div class="service-header">
        <button class="manage" @click="emit('manage')" :aria-label="'管理' + name + '账号'">{{ name }}</button>
        <a v-if="externalLink" :href="externalLink" target="_blank" rel="noopener noreferrer" :aria-label="'访问' + name + '官网'" title="访问官网">
          <svg width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
        </a>
      </div>
      <p v-if="description">{{ description }}</p>
      <div class="service-status">
        <span v-if="accountCount > 0" class="status-active">已登录 {{ accountCount }} 个账号</span>
        <span v-else>{{ emptyStatus || '未配置' }}</span>
        <span v-if="statusText">{{ statusText }}</span>
      </div>
    </div>
    <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m9 6 6 6-6 6" />
    </svg>
  </article>
</template>

<style scoped>
.service-card, .service-header, .service-status {
  display: flex;
  align-items: center;
  gap: 6px;
}
.service-card {
  position: relative;
  gap: 12px;
  padding: 14px;
  border: 1px solid hsl(var(--border));
  border-radius: 9px;
  color: hsl(var(--muted-foreground));
  font-size: 13px;
}
.service-card:hover, .service-card:focus-within {
  border-color: hsl(var(--primary) / .55);
  background: hsl(var(--primary) / .04);
}
.service-info { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.service-icon { align-self: flex-start; margin-top: 3px; }
.manage { font-size: 15px; font-weight: 600; color: hsl(var(--foreground)); }
.manage::after { content: ''; position: absolute; inset: 0; }
.service-header a { position: relative; padding: 6px; }
.service-header a:hover { color: #2563eb; }
.service-status { flex-wrap: wrap; margin-top: 6px; font-size: 12px; }
.status-active { color: #047857; background: #ecfdf5; padding: 2px 6px; border-radius: 5px; }
</style>
