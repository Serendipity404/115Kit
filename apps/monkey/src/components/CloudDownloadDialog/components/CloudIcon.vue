<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    focusable="false"
    :viewBox="viewBox"
  >
    <path fill="currentColor" :d="path" />
  </svg>
</template>

<script setup lang="ts">
import type { IconifyIcon } from '@iconify/vue'
import { computed } from 'vue'

const props = defineProps<{ icon: IconifyIcon }>()
const path = computed(() => props.icon.body.match(/\sd="([^"]+)"/)?.[1] ?? '')
const viewBox = computed(() => [
  props.icon.left ?? 0,
  props.icon.top ?? 0,
  props.icon.width ?? 16,
  props.icon.height ?? 16,
].join(' '))
</script>
