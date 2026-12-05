<template>
  <div v-if="open" :class="styles.overlay" role="dialog" aria-modal="true" aria-label="选择 BT 文件" @click.self="emit('cancel')">
    <section :class="styles.dialog">
      <header :class="styles.header">
        <div :class="styles.heading">
          <span :class="styles.titleIcon"><Icon :icon="ICON_TORRENT" /></span><div class="min-w-0">
            <h2 :class="styles.title">
              配置 BT 下载任务
            </h2><p :class="styles.subtitle" :title="data.torrent_name">
              {{ data.torrent_name }}
            </p>
          </div>
        </div>
        <button type="button" :class="styles.close" :disabled="loading" aria-label="关闭" @click="emit('cancel')">
          ×
        </button>
      </header>

      <section :class="styles.statsGrid">
        <div><span>种子内容</span><strong>{{ selectable.length }} 项</strong></div>
        <div><span>种子总大小</span><strong>{{ formatBytes(data.file_size) }}</strong></div>
        <div><span>已选文件</span><strong>{{ selected.size }} 项</strong></div>
        <div><span>已选大小</span><strong>{{ formatBytes(selectedSize) }}</strong></div>
      </section>

      <section :class="styles.destinationCard">
        <div :class="styles.cardTitle">
          <span><Icon :icon="ICON_FOLDER" /> 保存位置</span><small>任务会保存到所选目录下的子目录</small>
        </div>
        <div :class="styles.destinationRow">
          <button type="button" :class="styles.destinationButton" :title="directory.fullPath" @click="folderPickerOpen = true">
            <Icon :icon="ICON_FOLDER" /><span><strong>{{ directory.name }}</strong><small>{{ directory.fullPath }}</small></span><b>›</b>
          </button>
          <span :class="styles.pathDivider">/</span>
          <label :class="styles.savePath"><span>BT 子目录</span><input v-model.trim="savePath" type="text" class="input input-bordered input-sm" placeholder="BT 保存子目录名称"></label>
        </div>
      </section>

      <section :class="styles.filePanel">
        <header :class="styles.fileToolbar">
          <div>
            <button type="button" class="btn btn-link btn-xs" :disabled="allSelected" @click="selectAll">
              全选
            </button><button type="button" class="btn btn-link btn-xs" @click="invertSelection">
              反选
            </button><span>已选 {{ selected.size }}/{{ selectable.length }}</span>
          </div>
          <label :class="styles.search"><Icon :icon="ICON_SEARCH" /><input v-model="query" class="input input-ghost input-xs" placeholder="搜索种子内文件"></label>
        </header>
        <div :class="styles.tableHeader">
          <span>选择</span><span>文件路径</span><span>大小</span>
        </div>
        <div :class="styles.tableBody">
          <button v-for="entry in visibleEntries" :key="entry.index" type="button" :class="[styles.tableRow, selected.has(entry.index) && styles.tableSelected]" @click="toggle(entry.index)">
            <span><input type="checkbox" class="checkbox checkbox-primary checkbox-xs" :checked="selected.has(entry.index)" tabindex="-1"></span>
            <span :title="entry.file.path">{{ entry.file.path }}</span>
            <span>{{ formatBytes(entry.file.size) }}</span>
          </button>
          <div v-if="!visibleEntries.length" :class="styles.empty">
            <Icon :icon="ICON_SEARCH" /><strong>没有匹配的文件</strong><span>请尝试其他关键词</span>
          </div>
        </div>
      </section>

      <footer :class="styles.footer">
        <span :class="styles.footerHint">将下载 {{ selected.size }} 项（{{ formatBytes(selectedSize) }}）到 {{ directory.name }} / {{ savePath || data.torrent_name }}</span>
        <div>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="loading" @click="emit('cancel')">
            取消
          </button><button type="button" class="btn btn-primary btn-sm" :disabled="loading || selected.size === 0" @click="submit">
            <span v-if="loading" class="loading loading-spinner loading-sm" />{{ loading ? '正在添加…' : `开始下载 ${selected.size} 项` }}
          </button>
        </div>
      </footer>
    </section>

    <FolderPicker :open="folderPickerOpen" :initial-cid="directory.cid" :history="history" @cancel="folderPickerOpen = false" @confirm="selectDirectory" />
  </div>
</template>

<script setup lang="ts">
import type { CloudDownloadDirectory, TorrentParseResponse } from '@/utils/drive115/cloudDownload'
import { computed, ref, watch } from 'vue'
import { ICON_FOLDER, ICON_SEARCH, ICON_TORRENT } from '@/icons/cloudDownload'
import { clsx } from '@/utils/clsx'
import { formatBytes } from '../cloudDownloadDialog.utils'
import Icon from './CloudIcon.vue'
import FolderPicker from './FolderPicker.vue'

const props = defineProps<{ open: boolean, data: TorrentParseResponse, directory: CloudDownloadDirectory, history: CloudDownloadDirectory[], loading: boolean }>()
const emit = defineEmits<{
  'cancel': []
  'confirm': [payload: { wanted: number[], directory: CloudDownloadDirectory, savePath: string }]
  'update:directory': [directory: CloudDownloadDirectory]
}>()
const selected = ref(new Set<number>())
const savePath = ref('')
const query = ref('')
const folderPickerOpen = ref(false)
const selectable = computed(() => props.data.torrent_filelist_web.map((file, index) => ({ file, index })).filter(entry => entry.file.wanted !== -1))
const visibleEntries = computed(() => {
  const normalized = query.value.trim().toLocaleLowerCase()
  return normalized ? selectable.value.filter(entry => entry.file.path.toLocaleLowerCase().includes(normalized)) : selectable.value
})
const selectedSize = computed(() => selectable.value.filter(entry => selected.value.has(entry.index)).reduce((sum, entry) => sum + entry.file.size, 0))
const allSelected = computed(() => selectable.value.length > 0 && selectable.value.every(entry => selected.value.has(entry.index)))

function resetSelection() {
  selected.value = new Set(selectable.value.filter(entry => entry.file.wanted === 1).map(entry => entry.index))
  savePath.value = props.data.torrent_name
  query.value = ''
}
function toggle(index: number) {
  const next = new Set(selected.value)
  if (next.has(index))
    next.delete(index)
  else
    next.add(index)
  selected.value = next
}
function selectAll() {
  selected.value = new Set(selectable.value.map(entry => entry.index))
}
function invertSelection() {
  selected.value = new Set(selectable.value.filter(entry => !selected.value.has(entry.index)).map(entry => entry.index))
}
function selectDirectory(directory: CloudDownloadDirectory) {
  folderPickerOpen.value = false
  emit('update:directory', directory)
}
function submit() {
  emit('confirm', { wanted: [...selected.value].sort((a, b) => a - b), directory: props.directory, savePath: savePath.value || props.data.torrent_name })
}
watch(() => [props.open, props.data.info_hash] as const, ([open]) => {
  if (open)
    resetSelection()
}, { immediate: true })

const styles = clsx({
  overlay: 'fixed inset-0 z-[2147483500] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm',
  dialog: 'bg-base-100 flex h-[min(820px,96vh)] w-[min(1050px,97vw)] flex-col overflow-hidden rounded-2xl shadow-2xl',
  header: 'border-base-300 flex items-start justify-between border-b px-6 py-5',
  heading: 'flex min-w-0 items-center gap-3',
  titleIcon: 'bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl [&>svg]:size-6',
  title: 'text-base-content m-0 text-lg font-semibold',
  subtitle: 'text-base-content/60 mt-1 truncate text-xs',
  close: 'btn btn-circle btn-ghost btn-sm text-xl',
  statsGrid: '[&>div]:border-base-300 grid grid-cols-2 gap-3 px-6 pt-4 md:grid-cols-4 [&_span]:text-xs [&_span]:opacity-55 [&_strong]:mt-1 [&>div]:flex [&>div]:flex-col [&>div]:rounded-xl [&>div]:border [&>div]:p-3',
  destinationCard: 'border-base-300 mx-6 mt-4 space-y-3 rounded-xl border p-4',
  cardTitle: '[&_svg]:text-primary flex items-center justify-between gap-3 text-sm font-semibold [&_small]:font-normal [&_small]:opacity-55 [&_svg]:size-5 [&>span]:flex [&>span]:items-center [&>span]:gap-2',
  destinationRow: 'grid items-end gap-3 md:grid-cols-[minmax(220px,0.8fr)_auto_minmax(240px,1fr)]',
  destinationButton: 'border-base-300 bg-base-200 [&>svg]:text-warning flex min-w-0 items-center gap-3 rounded-lg border p-2 text-left [&_small]:truncate [&_small]:text-[10px] [&_small]:opacity-50 [&_strong]:truncate [&>b]:opacity-40 [&>span]:flex [&>span]:min-w-0 [&>span]:flex-1 [&>span]:flex-col [&>svg]:size-6',
  pathDivider: 'hidden pb-2 opacity-40 md:block',
  savePath: 'flex min-w-0 flex-col gap-1 text-xs [&>span]:opacity-55',
  filePanel: 'border-base-300 mx-6 my-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border',
  fileToolbar: 'bg-base-200 flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs [&>div]:flex [&>div]:items-center [&>div]:gap-2 [&>div_span]:opacity-55',
  search: 'border-base-300 bg-base-100 flex items-center gap-1 rounded-lg border px-2 [&>input]:w-48 [&>svg]:size-4 [&>svg]:opacity-45',
  tableHeader: 'border-base-300 grid grid-cols-[60px_minmax(0,1fr)_100px] gap-3 border-y px-4 py-2 text-xs font-semibold opacity-60',
  tableBody: 'min-h-0 flex-1 overflow-y-auto',
  tableRow: 'border-base-300 hover:bg-base-200 grid w-full grid-cols-[60px_minmax(0,1fr)_100px] items-center gap-3 border-b px-4 py-3 text-xs transition [&>span:nth-child(1)]:text-center [&>span:nth-child(2)]:truncate [&>span:nth-child(2)]:text-left [&>span:nth-child(3)]:text-right [&>span:nth-child(3)]:opacity-60',
  tableSelected: 'bg-primary/10 text-primary',
  empty: 'flex min-h-40 flex-col items-center justify-center gap-2 text-xs opacity-55 [&>svg]:size-8',
  footer: 'border-base-300 flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4 [&>div]:flex [&>div]:gap-2',
  footerHint: 'text-base-content/55 max-w-2xl truncate text-xs',
})
</script>

<style module>
/* 样式由 Shadow DOM 内注入的 Tailwind/DaisyUI 主题提供。 */
</style>
