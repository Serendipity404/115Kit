<template>
  <div ref="rootRef" class="svc-cover">
    <!-- 错误状态 -->
    <div v-if="videoCover.error" class="svc-cover__error">
      {{ videoCover.error }}
    </div>
    <!-- 加载中 -->
    <div v-else-if="videoCover.isLoading" class="svc-cover__loading" />
    <!-- 内容 -->
    <div
      v-else-if="videoCover.isReady"
      class="svc-cover__list"
    >
      <a
        v-for="(thumbnail, index) in videoCover.state"
        :key="index"
        class="svc-cover__thumb"
        @click.prevent.stop="openPhotoSwipe(index)"
      >
        <img
          :src="thumbnail.img"
          :alt="`视频封面 ${index + 1}`"
          class="svc-cover__thumb-img"
        >
      </a>
    </div>
  </div>
</template>

<script setup lang="ts">
import PhotoSwipe from 'photoswipe'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useSmartVideoCover } from '@/hooks/useVideoCover'
import { shouldRetryVideoCover } from './StorageVideoCover.utils'
import 'photoswipe/style.css'

const props = defineProps<{
  pickCode: string
  sha1: string
  duration: number
  scrollTarget: HTMLElement
}>()

/** 文件列表视频封面数量 */
const FILELIST_VIDEO_COVER_NUM = 5

/** 根元素引用 */
const rootRef = ref<HTMLElement>()
/** PhotoSwipe 实例 */
let pswp: PhotoSwipe | null = null

/** 滚动目标 */
const scrollTargetRef = computed(() => props.scrollTarget)

/** 选项 */
const options = computed(() => ({
  sha1: props.sha1,
  pickCode: props.pickCode,
  coverNum: FILELIST_VIDEO_COVER_NUM,
  duration: props.duration,
}))

/** 智能视频封面 hook */
const { videoCover } = useSmartVideoCover(options, {
  elementRef: rootRef,
  scrollTarget: scrollTargetRef,
})

/** 当前预览是否处于可重试的失败或空白状态 */
function shouldRetry(): boolean {
  return shouldRetryVideoCover({
    isReady: videoCover.isReady,
    isLoading: videoCover.isLoading,
    hasError: Boolean(videoCover.error),
  })
}

defineExpose({ shouldRetry })

/** 打开 PhotoSwipe */
function openPhotoSwipe(index: number) {
  if (!videoCover.isReady) {
    return
  }
  // 直接使用 PhotoSwipe 核心类（静态导入），绕开 lightbox 对 window.pswp 的依赖：
  // Violentmonkey 沙箱 window proxy 不允许 delete 属性，lightbox 关闭时内部
  // `delete window.pswp` 会抛错导致状态残留、无法重复打开/关闭。
  // 每次打开重建实例，状态干净。
  try {
    pswp?.destroy()
  }
  catch {
    // ignore
  }
  pswp = new PhotoSwipe({
    dataSource: videoCover.state.map(item => ({
      src: item.img,
      width: item.width,
      height: item.height,
      alt: '视频封面',
    })),
    index,
    showHideAnimationType: 'fade',
    mouseMovePan: true,
    initialZoomLevel: 'fit',
    secondaryZoomLevel: 2,
    maxZoomLevel: 4,
    wheelToZoom: true,
    bgOpacity: 0.9,
  })
  pswp.init()
}

// 组件销毁时清理
onBeforeUnmount(() => {
  try {
    pswp?.destroy()
  }
  catch {
    // ignore
  }
  pswp = null
})
</script>

<style scoped>
.svc-cover {
  width: 100%;
  height: 100%;
}

.svc-cover__list {
  display: flex;
  height: 100%;
  width: 100%;
  overflow: hidden;
  background: #0f172a;
  border-radius: 6px;
}

.svc-cover__thumb {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: zoom-in;
  text-decoration: none;
  transition: opacity 0.15s ease;
}

.svc-cover__thumb:hover {
  opacity: 0.85;
}

.svc-cover__thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

.svc-cover__loading {
  width: 100%;
  height: 100%;
  background: linear-gradient(
    90deg,
    rgba(148, 163, 184, 0.15) 25%,
    rgba(148, 163, 184, 0.3) 37%,
    rgba(148, 163, 184, 0.15) 63%
  );
  background-size: 400% 100%;
  animation: svc-shimmer 1.4s ease infinite;
  border-radius: 6px;
}

.svc-cover__error {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  width: 100%;
  color: #94a3b8;
  font-size: 12px;
  padding: 0 8px;
  text-align: center;
  box-sizing: border-box;
}

@keyframes svc-shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}
</style>
