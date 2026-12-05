<template>
  <div
    :class="styles.overlay"
    role="dialog"
    aria-modal="true"
    aria-label="添加云下载任务"
    @click.self="closeDialog"
  >
    <section
      :class="styles.dialog"
      @keydown.stop
      @keyup.stop
      @copy.stop
      @cut.stop
      @paste.stop
      @contextmenu.stop
      @compositionstart.stop
      @compositionupdate.stop
      @compositionend.stop
    >
      <header :class="styles.header">
        <div :class="styles.heading">
          <span :class="styles.titleIcon"><Icon :icon="ICON_CLOUD_DOWNLOAD" /></span>
          <div>
            <h1 :class="styles.title">
              添加云下载任务
            </h1>
            <p :class="styles.subtitle">
              新旧页面使用同一套任务流程，确认链接与保存位置后再提交
            </p>
          </div>
        </div>
        <button type="button" :class="styles.close" :disabled="busy" aria-label="关闭" @click="closeDialog">
          ×
        </button>
      </header>

      <main :class="styles.body">
        <template v-if="hasResults">
          <section :class="[styles.resultHero, failedResults.length ? styles.resultHeroWarning : styles.resultHeroSuccess]">
            <Icon :icon="failedResults.length ? ICON_CONFLICT : ICON_SUCCESS" />
            <div :class="styles.grow">
              <strong>{{ resultTitle }}</strong>
              <p>{{ resultDetail }}</p>
            </div>
            <span :class="styles.resultSource">{{ resultSource === 'bt' ? 'BT 任务' : '链接任务' }}</span>
          </section>

          <section :class="styles.resultStats">
            <div><span>任务总数</span><strong>{{ partialResults.length }}</strong></div>
            <div><span>添加成功</span><strong class="text-success">{{ succeededCount }}</strong></div>
            <div><span>添加失败</span><strong :class="failedResults.length ? 'text-error' : 'text-base-content'">{{ failedResults.length }}</strong></div>
            <div><span>保存位置</span><strong :title="lastSubmittedDirectory?.fullPath">{{ lastSubmittedDirectory?.name || '未记录' }}</strong></div>
          </section>

          <section v-if="lastSubmittedDirectory" :class="styles.resultDestination">
            <Icon :icon="ICON_FOLDER" />
            <span><small>任务保存到</small><strong :title="lastSubmittedDirectory.fullPath">{{ lastSubmittedDirectory.fullPath }}</strong></span>
          </section>

          <div v-if="specialError" :class="styles.special">
            <div><strong>{{ specialError.title }}</strong><p>{{ specialError.description }}</p></div>
            <a :href="specialError.href" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">{{ specialError.action }}</a>
          </div>

          <section :class="styles.resultPanel">
            <header :class="styles.resultPanelHeader">
              <div :class="styles.resultFilters">
                <button v-for="filter in resultFilters" :key="filter.value" type="button" class="btn btn-xs" :class="[resultFilter === filter.value ? 'btn-primary' : 'btn-ghost']" @click="resultFilter = filter.value">
                  {{ filter.label }} <span>{{ filter.count }}</span>
                </button>
              </div>
              <button v-if="failedResults.length && resultSource === 'links'" type="button" class="btn btn-outline btn-error btn-xs" @click="retryFailed">
                重试失败项
              </button>
            </header>
            <div :class="styles.resultList">
              <div v-for="(item, index) in filteredResults" :key="item.url || item.info_hash || index" :class="styles.resultItem">
                <Icon :icon="item.state ? ICON_SUCCESS : ICON_ERROR" :class="item.state ? styles.successIcon : styles.errorIcon" />
                <span :class="styles.resultName" :title="cloudDownloadResultName(item)"><strong>{{ cloudDownloadResultName(item) }}</strong><small v-if="item.url && item.name">{{ item.url }}</small></span>
                <span :class="item.state ? styles.successBadge : styles.errorBadge">{{ item.state ? '已创建' : '添加失败' }}</span>
                <small v-if="!item.state" :class="styles.resultReason">{{ item.error_msg || item.errtype || '服务端未返回失败原因' }}</small>
              </div>
            </div>
          </section>
        </template>

        <template v-else>
          <section :class="styles.statsGrid">
            <div :class="styles.stat">
              <Icon :icon="ICON_LINK" /><span>有效链接<strong>{{ inputSummary.validCount }}</strong></span>
            </div>
            <div :class="[styles.stat, inputSummary.invalidCount && styles.statWarning]">
              <Icon :icon="ICON_CONFLICT" /><span>无效链接<strong>{{ inputSummary.invalidCount }}</strong></span>
            </div>
            <div :class="styles.stat">
              <Icon :icon="ICON_QUOTA" /><span>剩余配额<strong>{{ quotaDisplay }}</strong></span>
            </div>
            <div :class="styles.stat">
              <Icon :icon="ICON_FOLDER" /><span>保存位置<strong :title="selectedDirectory?.fullPath">{{ destinationLoading ? '确认中…' : selectedDirectory?.name || '未选择' }}</strong></span>
            </div>
          </section>

          <section :class="styles.workspace">
            <div :class="styles.inputPanel">
              <div :class="styles.panelHeader">
                <span><Icon :icon="ICON_LINK" /> 下载链接</span>
                <small>一行一个，最多 {{ MAX_CLOUD_DOWNLOAD_LINKS }} 个</small>
              </div>
              <div :class="styles.protocols">
                <span>HTTP / HTTPS</span><span>FTP</span><span>Magnet</span><span>ed2k</span>
              </div>
              <textarea
                v-model="input"
                :class="styles.textarea"
                :disabled="submitting"
                placeholder="粘贴下载链接，多个链接请换行…"
                @input="clearFeedback"
                @paste="handleLinkPaste"
              />
              <div :class="styles.inputMeta">
                <span>非空行 {{ inputSummary.nonEmptyLines }}</span>
                <span>还可添加 {{ inputSummary.remainingCapacity }}</span>
                <span>{{ input.length.toLocaleString() }} / {{ MAX_CLOUD_DOWNLOAD_INPUT_LENGTH.toLocaleString() }} 字符</span>
              </div>
              <div v-if="inputSummary.rejected.length" :class="styles.rejected">
                <div><Icon :icon="ICON_CONFLICT" /><strong>有 {{ inputSummary.invalidCount }} 个链接无法识别</strong></div>
                <ul>
                  <li v-for="link in inputSummary.rejected.slice(0, 5)" :key="link" :title="link">
                    {{ link }}
                  </li>
                </ul>
                <small v-if="inputSummary.rejected.length > 5">另有 {{ inputSummary.rejected.length - 5 }} 项未展开</small>
              </div>
            </div>

            <aside :class="styles.sidePanel">
              <section :class="styles.destinationCard">
                <div :class="styles.cardTitle">
                  <span><Icon :icon="ICON_FOLDER" /> 保存位置</span><span :class="styles.safeBadge">提交前可修改</span>
                </div>
                <button type="button" :class="styles.destinationButton" :disabled="destinationLoading || !selectedDirectory" :title="selectedDirectory?.fullPath" @click="folderPickerOpen = true">
                  <span v-if="destinationLoading" class="loading loading-spinner loading-sm text-primary" />
                  <Icon v-else :icon="ICON_FOLDER" />
                  <span><strong>{{ destinationLoading ? '正在确认保存位置' : selectedDirectory?.name || '选择目录' }}</strong><small>{{ destinationLoading ? '链接可先输入，确认完成后即可提交' : selectedDirectory?.fullPath || '尚未加载保存位置' }}</small></span>
                  <b>›</b>
                </button>
                <div v-if="destinationError" :class="styles.inlineError">
                  <span>{{ destinationError }}</span><button type="button" class="btn btn-ghost btn-xs" @click="initializeDestination">
                    重试
                  </button>
                </div>
                <label :class="styles.currentToggle"><input v-model="useCurrentDirectory" type="checkbox" class="toggle toggle-primary toggle-sm" :disabled="destinationLoading" @change="changeDefaultDirectoryMode"><span><strong>默认使用当前目录</strong><small>关闭时优先使用最近目录或 115 默认目录</small></span></label>
                <div v-if="history.length" :class="styles.history">
                  <span>最近使用</span><div>
                    <button v-for="directory in history" :key="directory.cid" type="button" class="btn btn-xs" :class="[selectedDirectory?.cid === directory.cid ? 'btn-primary' : 'btn-ghost border-base-300 border']" :disabled="destinationLoading" :title="directory.fullPath" @click="selectedDirectory = directory">
                      {{ directory.name }}
                    </button>
                  </div>
                </div>
                <div v-else-if="historyLoading" :class="styles.inlineLoading">
                  <span class="loading loading-spinner loading-xs" /> 正在加载最近目录…
                </div>
                <div v-else-if="historyError" :class="styles.inlineError">
                  <span>{{ historyError }}</span><button type="button" class="btn btn-ghost btn-xs" @click="loadRecentDirectories">
                    重试
                  </button>
                </div>
              </section>

              <section :class="styles.btCard">
                <div :class="styles.cardTitle">
                  <span><Icon :icon="ICON_TORRENT" /> BT 种子任务</span><span class="badge badge-ghost badge-xs">.torrent</span>
                </div>
                <p>上传种子后可选择文件、保存目录和 BT 子目录名称。</p>
                <button type="button" class="btn btn-outline btn-primary btn-sm w-full" :disabled="busy || !selectedDirectory" @click="torrentInput?.click()">
                  <span v-if="torrentBusy" class="loading loading-spinner loading-sm" />{{ torrentBusy ? `上传并解析 ${uploadProgress}%` : '选择 BT 种子文件' }}
                </button>
                <progress v-if="torrentBusy" class="progress progress-primary w-full" :value="uploadProgress" max="100" />
              </section>

              <section :class="styles.quotaCard">
                <div><span><Icon :icon="ICON_QUOTA" /> 本月云下载配额</span><strong>{{ quotaLoading ? '加载中…' : quotaError ? '— / —' : `${quotaRemaining} / ${quotaTotal}` }}</strong></div>
                <progress v-if="!quotaLoading && !quotaError" class="progress progress-primary w-full" :value="quotaUsed" :max="Math.max(1, quotaTotal)" />
                <div v-else-if="quotaLoading" :class="styles.skeletonBar" />
                <small v-if="quotaError" :class="styles.inlineError"><span>{{ quotaError }}</span><button type="button" class="btn btn-ghost btn-xs" @click="loadQuota()">重试</button></small>
                <small v-else>{{ quotaLoading ? '正在读取本月配额…' : `已使用 ${quotaUsed} 个，剩余 ${quotaRemaining} 个` }}</small>
              </section>
            </aside>
          </section>

          <div v-if="specialError" :class="styles.special">
            <div><strong>{{ specialError.title }}</strong><p>{{ specialError.description }}</p></div>
            <a :href="specialError.href" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">{{ specialError.action }}</a>
          </div>
          <div v-if="error" :class="styles.error" role="alert">
            <Icon :icon="ICON_ERROR" /> <span>{{ error }}</span>
          </div>
          <div :class="styles.agreement">
            <Icon :icon="ICON_CONFLICT" /><span>请遵守 <a href="https://115.com/agreement.html" target="_blank" rel="noopener noreferrer" class="link link-primary">《115生活用户服务协议》</a>，严禁储存或传播违法违规内容，请勿轻信未知链接。</span>
          </div>
        </template>
      </main>

      <footer :class="styles.footer">
        <template v-if="hasResults">
          <span :class="styles.footerHint">结果会保留到你选择继续添加或完成，不会自动关闭。</span>
          <div :class="styles.actions">
            <button type="button" class="btn btn-ghost btn-sm" @click="continueAdding">
              继续添加
            </button><button type="button" class="btn btn-primary btn-sm" @click="closeDialog">
              完成
            </button>
          </div>
        </template>
        <template v-else>
          <span :class="styles.footerHint">{{ submitHint }}</span>
          <button type="button" class="btn btn-primary btn-sm min-w-32" :disabled="!canSubmit" @click="submitLinks">
            <span v-if="submitting" class="loading loading-spinner loading-sm" />{{ submitting ? `正在添加 ${inputSummary.validCount} 项…` : `开始下载${inputSummary.validCount ? ` ${inputSummary.validCount} 项` : ''}` }}
          </button>
        </template>
      </footer>
    </section>

    <input ref="torrentInput" type="file" accept=".torrent" class="hidden" @change="handleTorrentFile">
    <FolderPicker :open="folderPickerOpen" :initial-cid="selectedDirectory?.cid || '0'" :history="history" @cancel="folderPickerOpen = false" @confirm="selectDirectory" />
    <TorrentSelector v-if="torrentData && btDirectory" :open="torrentSelectorOpen" :data="torrentData" :directory="btDirectory" :history="history" :loading="btSubmitting" @cancel="closeTorrentSelector" @confirm="submitBtTask" @update:directory="btDirectory = $event" />
  </div>
</template>

<script setup lang="ts">
import type { CloudDownloadResultFilter } from './cloudDownloadDialog.utils'
import type { CloudDownloadDirectory, CloudDownloadTaskResult, TorrentParseResponse } from '@/utils/drive115/cloudDownload'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ICON_CLOUD_DOWNLOAD, ICON_CONFLICT, ICON_ERROR, ICON_FOLDER, ICON_LINK, ICON_QUOTA, ICON_SUCCESS, ICON_TORRENT } from '@/icons/cloudDownload'
import { clsx } from '@/utils/clsx'
import { addBtCloudDownloadTask, addCloudDownloadTasks, getBtUploadDirectoryId, parseTorrent, rememberCloudDownloadDirectory } from '@/utils/drive115/cloudDownload'
import { getCachedCloudDownloadDefaultDirectoryId, getCachedCloudDownloadDirectory, getCachedCloudDownloadQuota, getCachedCloudDownloadRecentDirectories, invalidateCloudDownloadQuotaCache, invalidateCloudDownloadRecentDirectoriesCache } from '@/utils/drive115/cloudDownload.cache'
import { MAX_CLOUD_DOWNLOAD_INPUT_LENGTH, MAX_CLOUD_DOWNLOAD_LINKS } from '@/utils/drive115/cloudDownload.utils'
import { uploadTorrent } from '@/utils/drive115/torrentUpload'
import { appLogger } from '@/utils/logger'
import { showToast } from '@/utils/toast'
import { userSettings } from '@/utils/userSettings'
import { buildCloudDownloadInputSummary, cloudDownloadResultName, filterCloudDownloadResults, insertCloudDownloadPastedText, normalizeRecentDirectories, selectVerifiedInitialDirectory, summarizeCloudDownloadResults, touchRecentDirectory } from './cloudDownloadDialog.utils'
import Icon from './components/CloudIcon.vue'
import FolderPicker from './components/FolderPicker.vue'
import TorrentSelector from './components/TorrentSelector.vue'

const props = withDefaults(defineProps<{ initialLink?: string, currentCid: string }>(), { initialLink: '' })
const emit = defineEmits<{ close: [] }>()
const logger = appLogger.sub('CloudDownloadDialog')
const input = ref(props.initialLink)
const destinationLoading = ref(true)
const historyLoading = ref(true)
const quotaLoading = ref(true)
const submitting = ref(false)
const error = ref('')
const destinationError = ref('')
const historyError = ref('')
const quotaError = ref('')
const partialResults = ref<CloudDownloadTaskResult[]>([])
const resultFilter = ref<CloudDownloadResultFilter>('all')
const resultSource = ref<'links' | 'bt'>('links')
const lastSubmittedDirectory = ref<CloudDownloadDirectory | null>(null)
const specialError = ref<{ title: string, description: string, action: string, href: string } | null>(null)
const selectedDirectory = ref<CloudDownloadDirectory | null>(null)
const currentDirectory = ref<CloudDownloadDirectory | null>(null)
const defaultDirectory = ref<CloudDownloadDirectory | null>(null)
const history = ref<CloudDownloadDirectory[]>([])
const folderPickerOpen = ref(false)
const useCurrentDirectory = ref(userSettings.value.cloudDownloadUseCurrentDirectory)
const quotaUsed = ref(0)
const quotaTotal = ref(0)
const torrentInput = ref<HTMLInputElement | null>(null)
const torrentBusy = ref(false)
const uploadProgress = ref(0)
const torrentData = ref<TorrentParseResponse | null>(null)
const torrentSha1 = ref('')
const torrentSelectorOpen = ref(false)
const btDirectory = ref<CloudDownloadDirectory | null>(null)
const btSubmitting = ref(false)
const dialogAbortController = new AbortController()
let torrentAbortController: AbortController | null = null

const inputSummary = computed(() => buildCloudDownloadInputSummary(input.value))
const quotaRemaining = computed(() => Math.max(0, quotaTotal.value - quotaUsed.value))
const quotaDisplay = computed(() => quotaLoading.value ? '…' : quotaError.value ? '—' : String(quotaRemaining.value))
const failedResults = computed(() => partialResults.value.filter(item => !item.state))
const succeededCount = computed(() => partialResults.value.filter(item => item.state).length)
const hasResults = computed(() => partialResults.value.length > 0)
const filteredResults = computed(() => filterCloudDownloadResults(partialResults.value, resultFilter.value))
const busy = computed(() => submitting.value || torrentBusy.value || btSubmitting.value)
const canSubmit = computed(() => !busy.value && !!selectedDirectory.value && inputSummary.value.validCount > 0 && inputSummary.value.invalidCount === 0 && !inputSummary.value.overLinkLimit && !inputSummary.value.overLengthLimit)
const resultTitle = computed(() => failedResults.value.length ? (succeededCount.value ? '部分任务已创建' : '任务添加失败') : '任务添加成功')
const resultDetail = computed(() => `共 ${partialResults.value.length} 项，成功 ${succeededCount.value} 项，失败 ${failedResults.value.length} 项`)
const resultFilters = computed(() => [
  { value: 'all' as const, label: '全部', count: partialResults.value.length },
  { value: 'success' as const, label: '成功', count: succeededCount.value },
  { value: 'failed' as const, label: '失败', count: failedResults.value.length },
])
const submitHint = computed(() => {
  if (submitting.value)
    return `正在向 115 提交 ${inputSummary.value.validCount} 个任务，请勿关闭弹框`
  if (inputSummary.value.overLengthLimit)
    return '输入内容超过 1 MiB，请分批添加'
  if (inputSummary.value.overLinkLimit)
    return `单次最多添加 ${MAX_CLOUD_DOWNLOAD_LINKS} 个链接`
  if (inputSummary.value.invalidCount)
    return `请先修正 ${inputSummary.value.invalidCount} 个无效链接`
  if (destinationLoading.value)
    return '正在确认保存位置，可先粘贴链接'
  if (!selectedDirectory.value)
    return '请先选择保存位置'
  return inputSummary.value.validCount ? `将添加到「${selectedDirectory.value.name}」` : '粘贴链接后将实时检查格式'
})

function setSpecialError(errcode?: number) {
  if (errcode === 10010) {
    specialError.value = { title: '云下载配额不足', description: '当前云下载配额已用完，请购买配额或升级 VIP 后重试。', action: '购买配额', href: '/life/mine/vip?c=601' }
    return true
  }
  if (errcode === 10013) {
    specialError.value = { title: '任务大小超出当前权益', description: '该任务需要年费 VIP 权益，请升级后重试。', action: '升级 VIP', href: '/life/mine/vip' }
    return true
  }
  return false
}

async function loadRecentDirectories() {
  historyLoading.value = true
  historyError.value = ''
  try {
    const raw = await getCachedCloudDownloadRecentDirectories(5)
    if (dialogAbortController.signal.aborted)
      return
    const cids = [...new Set(raw.map(item => item.file_id.trim()))]
    const resolvedEntries = await Promise.all(cids.map(async cid => [cid, await getCachedCloudDownloadDirectory(cid)] as const))
    if (dialogAbortController.signal.aborted)
      return
    const resolved = new Map<string, CloudDownloadDirectory>()
    resolvedEntries.forEach(([cid, directory]) => {
      if (directory)
        resolved.set(cid, directory)
    })
    history.value = normalizeRecentDirectories(raw, resolved)
  }
  catch (reason) {
    logger.warn('加载云下载历史目录失败', reason)
    history.value = []
    historyError.value = '最近目录加载失败'
  }
  finally {
    historyLoading.value = false
  }
}

function getVerifiedInitialDirectory(): CloudDownloadDirectory | null {
  return selectVerifiedInitialDirectory({ useCurrentDirectory: useCurrentDirectory.value, currentDirectory: currentDirectory.value, recentDirectories: history.value, defaultDirectory: defaultDirectory.value })
}

async function initializeDestination() {
  destinationLoading.value = true
  destinationError.value = ''
  selectedDirectory.value = null
  try {
    const [current, defaultCid] = await Promise.all([
      getCachedCloudDownloadDirectory(props.currentCid),
      getCachedCloudDownloadDefaultDirectoryId().catch(() => '0'),
      loadRecentDirectories(),
    ])
    if (dialogAbortController.signal.aborted)
      return
    currentDirectory.value = current
    defaultDirectory.value = await getCachedCloudDownloadDirectory(defaultCid)
    if (dialogAbortController.signal.aborted)
      return
    const directory = getVerifiedInitialDirectory()
    if (!directory) {
      throw new Error(useCurrentDirectory.value ? '无法确认当前目录，请重试' : '无法确认保存位置，请重试')
    }
    selectedDirectory.value = directory
  }
  catch (reason) {
    if (!dialogAbortController.signal.aborted) {
      destinationError.value = reason instanceof Error ? reason.message : '保存位置加载失败'
    }
  }
  finally {
    destinationLoading.value = false
  }
}

function initialize() {
  void initializeDestination()
  void loadQuota()
}

async function loadQuota(force = false) {
  quotaLoading.value = true
  quotaError.value = ''
  try {
    const quota = await getCachedCloudDownloadQuota(force)
    if (dialogAbortController.signal.aborted)
      return
    quotaUsed.value = quota.used ?? 0
    quotaTotal.value = quota.count ?? 0
  }
  catch (reason) {
    logger.warn('加载云下载配额失败', reason)
    if (!dialogAbortController.signal.aborted)
      quotaError.value = '配额加载失败'
  }
  finally {
    quotaLoading.value = false
  }
}

function changeDefaultDirectoryMode() {
  userSettings.value.cloudDownloadUseCurrentDirectory = useCurrentDirectory.value
  selectedDirectory.value = getVerifiedInitialDirectory()
  destinationError.value = selectedDirectory.value ? '' : '无法确认保存位置，请重试'
}
function selectDirectory(directory: CloudDownloadDirectory) {
  selectedDirectory.value = directory
  folderPickerOpen.value = false
}
async function rememberDirectory(directory: CloudDownloadDirectory) {
  history.value = touchRecentDirectory(history.value, directory)
  try {
    await rememberCloudDownloadDirectory(directory.cid, dialogAbortController.signal)
    invalidateCloudDownloadRecentDirectoriesCache()
  }
  catch (reason) {
    logger.warn('保存云下载历史目录失败', reason)
  }
}
function handleLinkPaste(event: ClipboardEvent) {
  const pastedText = event.clipboardData?.getData('text/plain')
  if (!pastedText) {
    return
  }

  event.preventDefault()
  const textarea = event.currentTarget as HTMLTextAreaElement
  const { value, caretPosition } = insertCloudDownloadPastedText(
    input.value,
    pastedText,
    textarea.selectionStart,
    textarea.selectionEnd,
  )
  input.value = value
  clearFeedback()
  nextTick(() => textarea.setSelectionRange(caretPosition, caretPosition))
}

function clearFeedback() {
  error.value = ''
  specialError.value = null
}
function resetResults() {
  partialResults.value = []
  resultFilter.value = 'all'
}
function continueAdding() {
  resetResults()
  clearFeedback()
  input.value = ''
}

async function submitLinks() {
  if (!canSubmit.value || !selectedDirectory.value)
    return
  clearFeedback()
  resetResults()
  const { urls, rejected } = inputSummary.value
  if (!urls.length) {
    error.value = '请至少输入一个有效下载链接'
    return
  }
  if (rejected.length) {
    error.value = `有 ${rejected.length} 个链接格式无效`
    return
  }
  submitting.value = true
  lastSubmittedDirectory.value = selectedDirectory.value
  resultSource.value = 'links'
  try {
    const response = await addCloudDownloadTasks(urls, selectedDirectory.value.cid, dialogAbortController.signal)
    const results = response.result ?? []
    const hasSpecialError = setSpecialError(response.errcode)
    results.forEach(item => setSpecialError(item.errcode))
    if (!results.length) {
      if (!hasSpecialError)
        error.value = response.error_msg || '添加云下载任务失败'
      return
    }
    partialResults.value = results
    const { succeeded, failed } = summarizeCloudDownloadResults(results)
    resultFilter.value = succeeded.length ? 'all' : 'failed'
    if (succeeded.length) {
      await rememberDirectory(selectedDirectory.value)
      invalidateCloudDownloadQuotaCache()
      await loadQuota(true)
      input.value = ''
      showToast(`已成功添加 ${succeeded.length} 个云下载任务`, failed.length ? 'warning' : 'success')
    }
  }
  catch (reason) {
    error.value = reason instanceof Error ? reason.message : '添加云下载任务失败'
  }
  finally {
    submitting.value = false
  }
}

function retryFailed() {
  const urls = failedResults.value.map(item => item.url).filter((url): url is string => Boolean(url))
  if (!urls.length) {
    error.value = '失败结果中没有可重试的链接'
    return
  }
  input.value = urls.join('\n')
  resetResults()
  void submitLinks()
}

async function handleTorrentFile(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file || torrentBusy.value)
    return
  clearFeedback()
  resetResults()
  if (!file.name.toLowerCase().endsWith('.torrent')) {
    error.value = '请选择 .torrent 种子文件'
    return
  }
  torrentBusy.value = true
  uploadProgress.value = 0
  torrentAbortController?.abort()
  torrentAbortController = new AbortController()
  try {
    const uploadCid = await getBtUploadDirectoryId(torrentAbortController.signal)
    const upload = await uploadTorrent(file, uploadCid, { signal: torrentAbortController.signal, onProgress: value => uploadProgress.value = value })
    const parsed = await parseTorrent(upload.data.sha1, torrentAbortController.signal)
    if (setSpecialError(parsed.errcode))
      return
    if (!parsed.state)
      throw new Error(parsed.error_msg || parsed.errtype || 'BT 种子解析失败')
    torrentSha1.value = upload.data.sha1
    torrentData.value = parsed
    btDirectory.value = selectedDirectory.value
    torrentSelectorOpen.value = true
  }
  catch (reason) {
    if (!torrentAbortController.signal.aborted)
      error.value = reason instanceof Error ? reason.message : 'BT 任务处理失败'
  }
  finally {
    torrentBusy.value = false
    uploadProgress.value = 0
  }
}
function closeTorrentSelector() {
  torrentSelectorOpen.value = false
  torrentData.value = null
  torrentSha1.value = ''
}
async function submitBtTask(payload: { wanted: number[], directory: CloudDownloadDirectory, savePath: string }) {
  if (!torrentData.value || btSubmitting.value)
    return
  btSubmitting.value = true
  clearFeedback()
  resetResults()
  const currentTorrent = torrentData.value
  try {
    const result = await addBtCloudDownloadTask({ infoHash: currentTorrent.info_hash, wanted: payload.wanted, destinationCid: payload.directory.cid, savePath: payload.savePath, sha1: torrentSha1.value || undefined }, dialogAbortController.signal)
    if (setSpecialError(result.errcode)) {
      torrentSelectorOpen.value = false
      return
    }
    if (!result.state)
      throw new Error(result.error_msg || result.errtype || 'BT 任务添加失败')
    await rememberDirectory(payload.directory)
    invalidateCloudDownloadQuotaCache()
    await loadQuota(true)
    lastSubmittedDirectory.value = payload.directory
    resultSource.value = 'bt'
    partialResults.value = [{ state: true, name: result.name || currentTorrent.torrent_name, info_hash: currentTorrent.info_hash }]
    closeTorrentSelector()
    showToast(`BT 任务添加成功${result.name ? `：${result.name}` : ''}`, 'success')
  }
  catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'BT 任务添加失败'
    showToast(error.value, 'warning', 5000)
  }
  finally {
    btSubmitting.value = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !busy.value)
    closeDialog()
}
function closeDialog() {
  if (busy.value)
    return
  dialogAbortController.abort()
  torrentAbortController?.abort()
  emit('close')
}
onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
  void initialize()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
  dialogAbortController.abort()
  torrentAbortController?.abort()
})

const styles = clsx({
  overlay: 'fixed inset-0 z-[2147483400] flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]',
  dialog: 'bg-base-100 flex max-h-[95vh] w-[min(1080px,97vw)] flex-col overflow-hidden rounded-2xl shadow-2xl',
  header: 'border-base-300 flex items-start justify-between border-b px-6 py-5',
  heading: 'flex items-center gap-3',
  titleIcon: 'bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl [&>svg]:size-7',
  title: 'text-base-content m-0 text-xl font-semibold',
  subtitle: 'text-base-content/60 mt-1 text-xs',
  close: 'btn btn-circle btn-ghost btn-sm text-xl',
  body: 'space-y-4 overflow-y-auto px-6 py-5',
  grow: 'min-w-0 flex-1',
  statsGrid: 'grid grid-cols-2 gap-3 md:grid-cols-4',
  stat: 'border-base-300 bg-base-100 [&>svg]:text-primary flex min-w-0 items-center gap-3 rounded-xl border p-3 text-xs [&_strong]:mt-1 [&_strong]:truncate [&_strong]:text-base [&>span]:flex [&>span]:min-w-0 [&>span]:flex-col [&>svg]:size-6',
  statWarning: 'border-warning/40 bg-warning/5 [&>svg]:text-warning',
  workspace: 'grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.85fr)]',
  inputPanel: 'border-base-300 flex min-h-[460px] min-w-0 flex-col rounded-xl border p-4',
  panelHeader: '[&_svg]:text-primary flex items-center justify-between gap-3 text-sm font-semibold [&_small]:font-normal [&_small]:opacity-55 [&_svg]:size-5 [&>span]:flex [&>span]:items-center [&>span]:gap-2',
  protocols: '[&>span]:badge [&>span]:badge-ghost [&>span]:badge-sm my-3 flex flex-wrap gap-2 text-[11px]',
  textarea: 'textarea textarea-bordered bg-base-100 focus:textarea-primary min-h-60 w-full flex-1 resize-none font-mono text-xs leading-5',
  inputMeta: 'text-base-content/50 mt-2 flex flex-wrap justify-between gap-2 text-[11px]',
  rejected: 'border-warning/30 bg-warning/5 [&>div]:text-warning mt-3 rounded-lg border p-3 text-xs [&_li]:truncate [&_small]:mt-2 [&_small]:block [&_small]:opacity-60 [&_svg]:size-4 [&_ul]:mt-2 [&_ul]:space-y-1 [&>div]:flex [&>div]:items-center [&>div]:gap-2',
  sidePanel: 'space-y-3',
  destinationCard: 'border-base-300 space-y-3 rounded-xl border p-4',
  cardTitle: '[&_svg]:text-primary flex items-center justify-between gap-2 text-sm font-semibold [&_svg]:size-5 [&>span]:flex [&>span]:items-center [&>span]:gap-2',
  safeBadge: 'badge badge-success badge-outline badge-xs',
  destinationButton: 'border-base-300 bg-base-200 [&>svg]:text-warning flex w-full items-center gap-3 rounded-xl border p-3 text-left [&_small]:truncate [&_small]:text-[11px] [&_small]:opacity-55 [&_strong]:truncate [&>b]:text-lg [&>b]:opacity-40 [&>span]:flex [&>span]:min-w-0 [&>span]:flex-1 [&>span]:flex-col [&>svg]:size-7',
  currentToggle: 'bg-base-200 flex cursor-pointer items-center gap-3 rounded-lg p-3 text-xs [&_small]:opacity-55 [&>span]:flex [&>span]:flex-col',
  history: 'space-y-2 text-xs [&_button]:max-w-28 [&_button]:truncate [&>div]:flex [&>div]:flex-wrap [&>div]:gap-2 [&>span]:opacity-55',
  inlineLoading: 'text-base-content/50 flex items-center gap-2 text-xs',
  inlineError: 'text-error flex items-center justify-between gap-2 text-xs',
  skeletonBar: 'skeleton h-2 w-full',
  btCard: 'border-base-300 space-y-3 rounded-xl border p-4 [&>p]:text-xs [&>p]:leading-5 [&>p]:opacity-60',
  quotaCard: 'border-base-300 [&_svg]:text-primary space-y-2 rounded-xl border p-4 text-xs [&_small]:opacity-55 [&_svg]:size-5 [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div_span]:flex [&>div_span]:items-center [&>div_span]:gap-2',
  special: 'border-warning bg-warning/10 text-warning-content flex items-center justify-between gap-4 rounded-xl border p-4 [&_p]:mt-1 [&_p]:text-xs',
  error: 'border-error/30 bg-error/10 text-error flex items-center gap-2 rounded-xl border p-3 text-sm [&>svg]:size-5',
  agreement: 'bg-base-200 flex items-start gap-2 rounded-lg p-3 text-[11px] leading-5 opacity-70 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0',
  resultHero: 'flex items-start gap-4 rounded-xl border p-5 [&_p]:mt-1 [&_p]:text-xs [&>svg]:size-10',
  resultHeroSuccess: 'border-success/30 bg-success/5 [&>svg]:text-success',
  resultHeroWarning: 'border-warning/30 bg-warning/5 [&>svg]:text-warning',
  resultSource: 'badge badge-outline badge-sm',
  resultStats: '[&>div]:border-base-300 [&>div]:bg-base-100 grid grid-cols-2 gap-3 md:grid-cols-4 [&_span]:text-xs [&_span]:opacity-55 [&_strong]:mt-1 [&_strong]:truncate [&_strong]:text-base [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:rounded-xl [&>div]:border [&>div]:p-3',
  resultDestination: 'border-base-300 bg-base-200 [&>svg]:text-warning flex items-center gap-3 rounded-xl border p-3 text-xs [&_small]:opacity-55 [&_strong]:truncate [&>span]:flex [&>span]:min-w-0 [&>span]:flex-col [&>svg]:size-7',
  resultPanel: 'border-base-300 overflow-hidden rounded-xl border',
  resultPanelHeader: 'bg-base-200 flex flex-wrap items-center justify-between gap-2 px-4 py-3',
  resultFilters: 'flex flex-wrap gap-1 [&_button_span]:opacity-60',
  resultList: 'divide-base-300 max-h-[430px] divide-y overflow-y-auto',
  resultItem: 'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3 text-xs',
  resultName: 'flex min-w-0 flex-col [&_small]:mt-1 [&_small]:truncate [&_small]:opacity-50 [&_strong]:truncate',
  resultReason: 'text-error col-start-2 col-end-4',
  successIcon: 'text-success size-5',
  errorIcon: 'text-error size-5',
  successBadge: 'badge badge-success badge-outline badge-xs',
  errorBadge: 'badge badge-error badge-outline badge-xs',
  footer: 'border-base-300 flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4',
  footerHint: 'text-base-content/55 max-w-2xl text-xs',
  actions: 'flex items-center gap-2',
})
</script>

<style module>
/* 样式由 Shadow DOM 内注入的 Tailwind/DaisyUI 主题提供。 */
</style>
