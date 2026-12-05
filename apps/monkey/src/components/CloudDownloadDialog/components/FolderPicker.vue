<template>
  <div v-if="open" :class="styles.overlay" role="dialog" aria-modal="true" aria-label="选择保存目录" @click.self="cancelPicker">
    <section :class="styles.dialog">
      <header :class="styles.header">
        <div :class="styles.heading">
          <span :class="styles.titleIcon"><Icon :icon="ICON_SCAN_FOLDER" /></span><div class="min-w-0">
            <h2 :class="styles.title">
              选择保存目录
            </h2><p :class="styles.subtitle" :title="current?.fullPath">
              浏览目录并选择云下载任务的保存位置
            </p>
          </div>
        </div>
        <button type="button" :class="styles.close" aria-label="关闭" :disabled="createSubmitting" @click="cancelPicker">
          ×
        </button>
      </header>

      <section :class="styles.currentCard">
        <Icon :icon="ICON_FOLDER" />
        <span :class="styles.currentInfo"><small>当前浏览位置</small><strong :title="current?.fullPath">{{ current?.fullPath || '根目录' }}</strong></span>
        <div :class="styles.currentActions">
          <b :class="styles.folderCount">{{ folders.length }} 个子目录</b>
          <button type="button" class="btn btn-outline btn-primary btn-xs" :disabled="loading || createSubmitting || !current" @click="openCreate">
            <Icon :icon="ICON_NEW_FOLDER" /> 新建文件夹
          </button>
        </div>
      </section>

      <div v-if="history.length" :class="styles.history.section">
        <span :class="styles.history.label">最近使用</span>
        <div :class="styles.history.list">
          <button v-for="directory in history" :key="directory.cid" type="button" :class="styles.history.item" :title="directory.fullPath" :disabled="createSubmitting" @click="navigate(directory.cid)">
            <Icon :icon="ICON_FOLDER" /> {{ directory.name }}
          </button>
        </div>
      </div>

      <nav :class="styles.breadcrumb" aria-label="目录路径">
        <button v-for="directory in path" :key="directory.cid" type="button" :class="styles.breadcrumbItem" :title="directory.fullPath" :disabled="createSubmitting" @click="navigate(directory.cid)">
          {{ directory.name }}
        </button>
      </nav>

      <form v-if="createOpen" :class="styles.createPanel" @submit.prevent="createFolder">
        <label for="cloud-download-folder-name" :class="styles.createLabel">在当前目录新建文件夹</label>
        <div :class="styles.createRow">
          <input
            id="cloud-download-folder-name"
            ref="createInput"
            v-model="createName"
            type="text"
            class="input input-bordered input-sm"
            maxlength="255"
            placeholder="请输入文件夹名称"
            :disabled="createSubmitting"
            @input="createError = ''"
            @keydown="handleCreateKeydown"
            @keyup.stop
            @copy.stop
            @cut.stop
            @paste.stop
          >
          <div :class="styles.createActions">
            <button type="button" class="btn btn-ghost btn-sm" :disabled="createSubmitting" @click="cancelCreate">
              取消
            </button>
            <button type="submit" class="btn btn-primary btn-sm" :disabled="createSubmitting || !createName.trim()">
              <span v-if="createSubmitting" class="loading loading-spinner loading-xs" />
              {{ createSubmitting ? '创建中…' : '创建并进入' }}
            </button>
          </div>
        </div>
        <p v-if="createError" :class="styles.createError" role="alert">
          {{ createError }}
        </p>
        <p v-else :class="styles.createHint">
          不得包含 &lt; &gt; : &quot; / \ | ? *，最多 255 个字符；Enter 创建，Esc 取消。
        </p>
      </form>

      <main :class="styles.body">
        <div v-if="loading" :class="styles.state">
          <span class="loading loading-spinner loading-md text-primary" /><strong>正在加载目录…</strong>
        </div>
        <div v-else-if="loadError" :class="styles.error">
          <Icon :icon="ICON_ERROR" /><strong>{{ loadErrorTitle }}</strong><span>{{ loadError }}</span><button type="button" class="btn btn-outline btn-sm" @click="load(retryCid || current?.cid || '0', loadErrorTitle)">
            重试进入
          </button>
        </div>
        <div v-else-if="!folders.length" :class="styles.state">
          <Icon :icon="ICON_FOLDER" /><strong>当前目录没有子目录</strong><span>可以直接选择当前目录作为保存位置，或在上方新建文件夹</span>
        </div>
        <div v-else :class="styles.folderList">
          <button v-for="folder in folders" :key="folder.cid" type="button" :class="styles.folder" :title="folder.fullPath" :disabled="createSubmitting" @click="navigate(folder.cid)">
            <span :class="styles.folderIcon"><Icon :icon="ICON_FOLDER" /></span>
            <span :class="styles.folderName"><strong>{{ folder.name }}</strong><small>{{ folder.fullPath }}</small></span>
            <span :class="styles.folderEnter">进入 ›</span>
          </button>
        </div>
      </main>

      <footer :class="styles.footer">
        <span :class="styles.footerPath">将保存到：<strong :title="current?.fullPath">{{ current?.fullPath || '尚未选择' }}</strong></span>
        <div>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="createSubmitting" @click="cancelPicker">
            取消
          </button><button type="button" class="btn btn-primary btn-sm" :disabled="loading || createSubmitting || !!loadError || !current" @click="confirm">
            选择当前目录
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { CloudDownloadDirectory } from '@/utils/drive115/cloudDownload'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ICON_ERROR, ICON_FOLDER, ICON_NEW_FOLDER, ICON_SCAN_FOLDER } from '@/icons/cloudDownload'
import { clsx } from '@/utils/clsx'
import { createCloudDownloadDirectory, listCloudDownloadDirectories } from '@/utils/drive115/cloudDownload'
import { validateCloudDownloadFolderName } from '../cloudDownloadDialog.utils'
import Icon from './CloudIcon.vue'

const props = defineProps<{ open: boolean, initialCid: string, history: CloudDownloadDirectory[] }>()
const emit = defineEmits<{ confirm: [directory: CloudDownloadDirectory], cancel: [] }>()
const loading = ref(false)
const loadError = ref('')
const loadErrorTitle = ref('目录加载失败')
const retryCid = ref('')
const current = ref<CloudDownloadDirectory | null>(null)
const path = ref<CloudDownloadDirectory[]>([])
const folders = ref<CloudDownloadDirectory[]>([])
const createInput = ref<HTMLInputElement | null>(null)
const createOpen = ref(false)
const createName = ref('')
const createError = ref('')
const createSubmitting = ref(false)
let loadController: AbortController | null = null
let createController: AbortController | null = null

async function load(cid: string, errorTitle = '目录加载失败'): Promise<boolean> {
  loadController?.abort()
  const controller = new AbortController()
  loadController = controller
  loading.value = true
  loadError.value = ''
  retryCid.value = ''
  try {
    const result = await listCloudDownloadDirectories(cid, controller.signal)
    current.value = result.directory
    path.value = result.path
    folders.value = result.folders
    loadErrorTitle.value = '目录加载失败'
    return true
  }
  catch (reason) {
    if (!controller.signal.aborted) {
      loadErrorTitle.value = errorTitle
      loadError.value = reason instanceof Error ? reason.message : '目录加载失败'
      retryCid.value = cid
    }
    return false
  }
  finally {
    if (loadController === controller)
      loading.value = false
  }
}

function resetCreateState() {
  createOpen.value = false
  createName.value = ''
  createError.value = ''
}

async function openCreate() {
  if (!current.value || loading.value || createSubmitting.value)
    return
  createOpen.value = true
  createName.value = ''
  createError.value = ''
  await nextTick()
  createInput.value?.focus()
}

function cancelCreate() {
  if (!createSubmitting.value)
    resetCreateState()
}

function handleCreateKeydown(event: KeyboardEvent) {
  event.stopPropagation()
  if (event.isComposing && event.key === 'Enter') {
    event.preventDefault()
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    cancelCreate()
  }
}

async function createFolder() {
  const parent = current.value
  if (!parent || createSubmitting.value)
    return

  const validation = validateCloudDownloadFolderName(
    createName.value,
    folders.value.map(folder => folder.name),
  )
  createName.value = validation.name
  if (validation.error) {
    createError.value = validation.error
    return
  }

  const controller = new AbortController()
  createController = controller
  createSubmitting.value = true
  createError.value = ''
  try {
    const created = await createCloudDownloadDirectory(
      parent.cid,
      validation.name,
      controller.signal,
    )
    if (createController !== controller)
      return
    resetCreateState()
    await load(created.cid, `文件夹“${created.name}”已创建，但进入失败`)
  }
  catch (reason) {
    if (!controller.signal.aborted) {
      createError.value = reason instanceof Error ? reason.message : '新建文件夹失败'
    }
  }
  finally {
    if (createController === controller) {
      createController = null
      createSubmitting.value = false
    }
  }
}

function navigate(cid: string) {
  if (createSubmitting.value)
    return
  resetCreateState()
  void load(cid)
}

function cancelPicker() {
  if (!createSubmitting.value)
    emit('cancel')
}

function confirm() {
  if (current.value && !loadError.value)
    emit('confirm', current.value)
}

function stopPendingRequests() {
  loadController?.abort()
  createController?.abort()
  loading.value = false
  createSubmitting.value = false
}

watch(() => props.open, (open) => {
  if (open) {
    resetCreateState()
    void load(props.initialCid || '0')
  }
  else {
    stopPendingRequests()
    resetCreateState()
  }
}, { immediate: true })
onBeforeUnmount(stopPendingRequests)

const styles = clsx({
  overlay: 'fixed inset-0 z-[2147483600] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm',
  dialog: 'bg-base-100 flex h-[min(720px,94vh)] w-[min(820px,96vw)] flex-col overflow-hidden rounded-2xl shadow-2xl',
  header: 'border-base-300 flex items-start justify-between border-b px-6 py-5',
  heading: 'flex min-w-0 items-center gap-3',
  titleIcon: 'bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl [&>svg]:size-6',
  title: 'text-base-content m-0 text-lg font-semibold',
  subtitle: 'text-base-content/60 mt-1 truncate text-xs',
  close: 'btn btn-circle btn-ghost btn-sm text-xl',
  currentCard: 'border-primary/20 bg-primary/5 [&>svg]:text-warning mx-6 mt-4 flex min-w-0 flex-wrap items-center gap-3 rounded-xl border p-3 text-xs [&>svg]:size-7',
  currentInfo: 'flex min-w-40 flex-1 flex-col [&_small]:opacity-55 [&_strong]:truncate',
  currentActions: 'flex shrink-0 items-center gap-2 [&_button>svg]:size-4',
  folderCount: 'badge badge-ghost badge-sm',
  history: {
    section: 'border-base-300 border-b px-6 py-3',
    label: 'text-base-content/60 mb-2 block text-xs',
    list: 'flex flex-wrap gap-2',
    item: 'btn btn-ghost btn-xs border-base-300 [&>svg]:text-warning max-w-36 truncate border [&>svg]:size-4',
  },
  breadcrumb: 'border-base-300 bg-base-200/60 flex min-h-11 items-center gap-1 overflow-x-auto border-b px-6 py-2',
  breadcrumbItem: 'btn btn-ghost btn-xs shrink-0 after:ml-1 after:content-["/"] last:after:content-none',
  createPanel: 'border-primary/20 bg-primary/5 mx-6 mt-3 rounded-xl border p-3',
  createLabel: 'text-base-content mb-2 block text-sm font-medium',
  createRow: 'flex flex-col gap-2 sm:flex-row [&>input]:min-w-0 [&>input]:flex-1',
  createActions: 'flex shrink-0 justify-end gap-2',
  createError: 'text-error mt-2 text-xs',
  createHint: 'text-base-content/55 mt-2 text-xs',
  body: 'min-h-0 flex-1 overflow-y-auto p-4',
  state: 'text-base-content/60 [&>svg]:text-warning flex h-full min-h-40 flex-col items-center justify-center gap-2 text-sm [&>span]:text-xs [&>svg]:size-10',
  error: 'text-error flex h-full min-h-40 flex-col items-center justify-center gap-2 text-sm [&>span]:text-xs [&>svg]:size-9',
  folderList: 'grid grid-cols-1 gap-2 sm:grid-cols-2',
  folder: 'border-base-300 hover:border-primary/40 hover:bg-primary/5 flex min-w-0 items-center rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-55',
  folderIcon: 'bg-warning/10 text-warning mr-3 flex size-9 shrink-0 items-center justify-center rounded-lg [&>svg]:size-5',
  folderName: 'flex min-w-0 flex-1 flex-col [&_small]:truncate [&_small]:text-[10px] [&_small]:opacity-45 [&_strong]:truncate [&_strong]:text-sm',
  folderEnter: 'text-primary ml-2 shrink-0 text-xs',
  footer: 'border-base-300 flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4 [&>div]:flex [&>div]:gap-2',
  footerPath: 'text-base-content/55 flex max-w-lg min-w-0 text-xs [&_strong]:truncate',
})
</script>

<style module>
/* 样式由 Shadow DOM 内注入的 Tailwind/DaisyUI 主题提供。 */
</style>
