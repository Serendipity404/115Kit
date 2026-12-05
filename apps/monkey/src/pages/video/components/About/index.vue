<template>
  <footer :class="styles.container">
    <h1 :class="styles.title">
      {{ script.name }}
    </h1>
    <p>v{{ script.version }} · ISC / MIT</p>
    <nav v-if="script.homepage || script.supportURL" aria-label="项目链接" :class="styles.links">
      <a v-if="script.homepage" :href="script.homepage" :class="styles.link" target="_blank" rel="noopener noreferrer">
        GitHub
      </a>
      <a v-if="script.supportURL" :href="script.supportURL" :class="styles.link" target="_blank" rel="noopener noreferrer">
        问题反馈
      </a>
    </nav>
  </footer>
</template>

<script setup lang="ts">
import { GM_info } from '$'
import { clsx } from '@/utils/clsx'

const { script } = GM_info
const styles = clsx({
  container: 'text-base-content/60 flex flex-col gap-4 py-8 text-center',
  title: 'text-2xl font-bold',
  links: 'flex flex-wrap items-center justify-center gap-4',
  link: 'link link-hover',
})
</script>
