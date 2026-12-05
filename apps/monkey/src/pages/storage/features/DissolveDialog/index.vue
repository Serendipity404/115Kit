<template>
  <div :class="styles.overlay" @click.self="close">
    <section
      :class="styles.dialog"
      @keydown.stop
      @keyup.stop
      @copy.stop
      @cut.stop
      @paste.stop
      @contextmenu.stop
    >
      <header :class="styles.header">
        <div :class="styles.heading">
          <span :class="styles.titleIcon"><Icon :icon="ICON_DISSOLVE" /></span>
          <div>
            <h2 :class="styles.title">
              解散子目录
            </h2>
            <p :class="styles.subtitle">
              递归汇总文件，并仅删除已经成功清空的目录
            </p>
          </div>
        </div>
        <button :class="styles.close" :disabled="phase === 'executing'" title="关闭" @click="close">
          ×
        </button>
      </header>

      <main :class="styles.body">
        <section :class="styles.scopeCard">
          <Icon :icon="scope.mode === 'invalid' ? ICON_CONFLICT : ICON_SCAN_FOLDER" :class="styles.scopeIcon" />
          <div :class="styles.grow">
            <strong>{{ scope.title }}</strong>
            <p>{{ scope.detail }}</p>
          </div>
          <span :class="scope.mode === 'selected' ? styles.selectedBadge : styles.scopeBadge">
            {{ scope.mode === 'all' ? '当前目录' : scope.mode === 'selected' ? '勾选范围' : '不可执行' }}
          </span>
        </section>

        <div v-if="scope.mode === 'invalid'" :class="styles.blockingAlert">
          <Icon :icon="ICON_CONFLICT" class="size-6 shrink-0" />
          <div><strong>请选择至少一个目录</strong><p>当前只选中了文件。为避免误操作，本工具不会自动改为处理当前目录的全部子目录。</p></div>
        </div>

        <template v-else>
          <section v-if="scope.mode === 'selected'" :class="styles.section">
            <div :class="styles.sectionTitle">
              <strong>文件汇总位置</strong><span>切换后会重新扫描并计算影响</span>
            </div>
            <div :class="styles.modeGrid">
              <label :class="[styles.modeCard, target === 'self' && styles.modeActive]">
                <input v-model="target" type="radio" value="self" class="radio radio-primary radio-sm">
                <Icon :icon="ICON_KEEP" :class="styles.modeIcon" />
                <span><strong>汇总到各选中目录</strong><small>推荐 · 保留选中目录和其中的直接文件</small></span>
              </label>
              <label :class="[styles.modeCard, target === 'parent' && styles.modeDanger]">
                <input v-model="target" type="radio" value="parent" class="radio radio-error radio-sm">
                <Icon :icon="ICON_DRIVE_FILE_MOVE" :class="styles.modeIcon" />
                <span><strong>全部汇总到当前目录</strong><small>选中目录本身也会在清空后删除</small></span>
              </label>
            </div>
          </section>

          <section :class="styles.flowCard">
            <div :class="styles.flowItem">
              <span>处理范围</span><strong>{{ modeDescription.source }}</strong>
            </div>
            <span :class="styles.arrow">→</span>
            <div :class="styles.flowItem">
              <span>文件移到</span><strong>{{ modeDescription.destination }}</strong>
            </div>
            <span :class="styles.arrow">→</span>
            <div :class="styles.flowItem">
              <span>操作结果</span><strong>{{ modeDescription.deleted }}</strong>
            </div>
          </section>
          <p :class="styles.keepHint">
            <Icon :icon="ICON_KEEP" /> 保留：{{ modeDescription.kept }}
          </p>

          <section v-if="phase === 'scanning'" :class="styles.loadingCard">
            <span class="loading loading-spinner loading-lg text-primary" />
            <div><strong>正在递归分析目录结构</strong><p>{{ scanProgress.currentPath || '正在读取处理范围…' }}</p><small>已扫描 {{ scanProgress.scannedDirectories }} 个目录，发现 {{ scanProgress.discoveredFiles }} 个待移动文件</small></div>
            <button class="btn btn-ghost btn-sm" @click="cancelScan">
              取消扫描
            </button>
          </section>

          <div v-else-if="scanError" :class="styles.errorAlert">
            <Icon :icon="ICON_ERROR" class="size-6 shrink-0" />
            <div :class="styles.grow">
              <strong>扫描失败</strong><p>{{ scanError }}</p>
            </div>
            <button class="btn btn-outline btn-sm" @click="startScan()">
              重新扫描
            </button>
          </div>

          <template v-else-if="plan">
            <section :class="styles.statsGrid">
              <div :class="styles.stat">
                <Icon :icon="ICON_FOLDER" /><span>根目录<strong>{{ plan.roots.length }}</strong></span>
              </div>
              <div :class="styles.stat">
                <Icon :icon="ICON_FILE" /><span>待移动文件<strong>{{ plan.files.length }}</strong></span>
              </div>
              <div :class="styles.stat">
                <Icon :icon="ICON_DELETE_FOLDER" /><span>待删除目录<strong>{{ plan.directories.length }}</strong></span>
              </div>
              <div :class="styles.stat">
                <Icon :icon="ICON_KEEP" /><span>原地保留<strong>{{ plan.keptDirectories.length }} 目录 / {{ plan.keptFiles.length }} 文件</strong></span>
              </div>
            </section>

            <div v-if="plan.ignoredFiles.length" :class="styles.infoAlert">
              <Icon :icon="ICON_FILE" class="size-5 shrink-0" />
              <span>已忽略同时勾选的 {{ plan.ignoredFiles.length }} 个文件：{{ summarizedIgnoredFiles }}</span>
            </div>

            <div v-if="plan.conflicts.length" :class="styles.conflictAlert">
              <Icon :icon="ICON_CONFLICT" class="size-6 shrink-0" />
              <div :class="styles.grow">
                <strong>发现 {{ plan.conflicts.length }} 组潜在同名冲突</strong><p>{{ conflictSummary }}。不会擅自覆盖或改名；115 若拒绝移动，对应目录会被安全保留。</p>
              </div>
            </div>

            <section :class="styles.detailsGrid">
              <details :class="styles.details" open>
                <summary>受影响的根目录（{{ plan.roots.length }}）</summary>
                <ul>
                  <li v-for="root in plan.roots" :key="root.id">
                    <Icon :icon="ICON_FOLDER" />{{ root.name }}
                  </li>
                </ul>
              </details>
              <details v-if="plan.conflicts.length" :class="styles.details">
                <summary>同名冲突明细（{{ plan.conflicts.length }}）</summary>
                <div v-for="conflict in plan.conflicts" :key="`${conflict.targetCid}-${conflict.name}`" :class="styles.conflictItem">
                  <strong>{{ conflict.name }}</strong><span>目标：{{ conflict.targetLabel }}</span><small>{{ conflict.existingTarget ? '目标位置已有同名项目；' : '' }}来源：{{ conflict.sourcePaths.join('、') }}</small>
                </div>
              </details>
            </section>

            <div :class="styles.snapshotNotice">
              <Icon :icon="ICON_SCAN_FOLDER" class="size-5 shrink-0" />
              <span>执行范围已冻结于 {{ snapshotTime }}。扫描后新增的文件或目录不在本次操作范围内。</span>
            </div>
            <div :class="styles.dangerAlert">
              <Icon :icon="ICON_CONFLICT" class="size-6 shrink-0" />
              <div><strong>移动和删除操作不可撤销</strong><p>程序会先移动文件，再由内到外删除空目录。任一步骤失败时会停止删除相关上层目录，尽量保留原结构。</p></div>
            </div>
          </template>

          <section v-if="phase === 'confirm' && plan" :class="styles.confirmCard">
            <div :class="styles.confirmTitle">
              <Icon :icon="ICON_CONFLICT" /> 最后确认
            </div>
            <ul>
              <li v-for="line in confirmationLines" :key="line">
                {{ line }}
              </li>
            </ul>
            <p :class="styles.confirmHint">
              点击“开始解散”后，还会显示独立的危险操作确认弹框；此时尚未发送任何移动或删除请求。
            </p>
          </section>

          <section v-if="phase === 'executing'" :class="styles.executionCard">
            <progress class="progress progress-primary w-full" :value="executionProgress.completed" :max="Math.max(1, executionProgress.total)" />
            <div><strong>正在{{ executionStageText }}</strong><span>{{ executionProgress.completed }}/{{ executionProgress.total }}</span></div>
            <p>{{ executionProgress.path }}</p><small>执行中请勿关闭页面；失败分支会自动停止删除。</small>
          </section>

          <section v-if="phase === 'result' && result" :class="[styles.resultCard, resultSummaryClass]">
            <div :class="styles.resultHeader">
              <Icon :icon="result.failures.length ? ICON_CONFLICT : ICON_SUCCESS" /><div><strong>{{ resultSummary.title }}</strong><p>{{ resultSummary.detail }}</p></div>
            </div>
            <div :class="styles.resultStats">
              <span>移动文件 <b>{{ result.moved }}</b></span><span>删除目录 <b>{{ result.deletedDirs }}</b></span><span>保留根目录 <b>{{ result.keptDirectories.length }}</b></span><span>忽略文件 <b>{{ result.ignoredFiles.length }}</b></span>
            </div>
            <details v-if="result.failures.length" :class="styles.resultDetails" open>
              <summary>需要检查的目录（{{ result.failures.length }}）</summary>
              <div v-for="failure in result.failures" :key="`${failure.directoryId}-${failure.stage}`" :class="styles.failureItem">
                <span :class="styles.failureBadge">{{ failureStageLabel(failure.stage) }}</span><strong>{{ failure.path }}</strong><small>{{ failure.reason }}</small>
              </div>
            </details>
            <details v-if="result.movedFiles.length" :class="styles.resultDetails">
              <summary :class="styles.resultDetailsSummary">
                <span><Icon :icon="ICON_DRIVE_FILE_MOVE" /> 已移动文件</span><b>{{ result.movedFiles.length }}</b>
              </summary>
              <div :class="styles.resultList">
                <div v-for="file in resultDetails.movedFiles" :key="file.id" :class="styles.resultListItem">
                  <Icon :icon="ICON_FILE" :class="styles.resultListIcon" />
                  <span :title="file.sourcePath">{{ file.sourcePath }}</span>
                  <b>→</b>
                  <span :title="file.targetLabel">{{ file.targetLabel }}</span>
                </div>
              </div>
              <p v-if="resultDetails.hiddenMovedFiles" :class="styles.resultMore">
                另有 {{ resultDetails.hiddenMovedFiles }} 个已移动文件未展开，顶部统计包含全部结果。
              </p>
            </details>
            <details v-if="result.deletedDirectories.length" :class="styles.resultDetails">
              <summary :class="styles.resultDetailsSummary">
                <span><Icon :icon="ICON_DELETE_FOLDER" /> 已删除目录</span><b>{{ result.deletedDirectories.length }}</b>
              </summary>
              <div :class="styles.resultList">
                <div v-for="directory in resultDetails.deletedDirectories" :key="directory.id" :class="styles.deletedResultItem">
                  <Icon :icon="ICON_DELETE_FOLDER" :class="styles.resultListIcon" />
                  <span :title="directory.path">{{ directory.path }}</span>
                </div>
              </div>
              <p v-if="resultDetails.hiddenDeletedDirectories" :class="styles.resultMore">
                另有 {{ resultDetails.hiddenDeletedDirectories }} 个已删除目录未展开，顶部统计包含全部结果。
              </p>
            </details>
          </section>
        </template>
      </main>

      <footer :class="styles.footer">
        <span :class="styles.footerHint">{{ footerHint }}</span>
        <div :class="styles.actions">
          <button v-if="phase === 'confirm'" class="btn btn-ghost btn-sm" @click="cancelConfirm">
            返回预览
          </button>
          <button v-else-if="phase === 'result' && result?.failures.length" class="btn btn-outline btn-sm" @click="rescanRemaining">
            重新扫描剩余项
          </button>
          <button v-else class="btn btn-ghost btn-sm" :disabled="phase === 'executing'" @click="close">
            取消
          </button>
          <button v-if="phase === 'ready' && plan" class="btn btn-error btn-sm" :disabled="!canExecute" @click="beginConfirm">
            确认范围
          </button>
          <button v-else-if="phase === 'confirm'" class="btn btn-error btn-sm" @click="openExecuteConfirmation">
            开始解散
          </button>
          <button v-else-if="phase === 'result'" class="btn btn-primary btn-sm" @click="close">
            完成
          </button>
        </div>
      </footer>
    </section>

    <div
      v-if="executeConfirmationOpen && plan"
      :class="styles.executeConfirmOverlay"
      @click.self="closeExecuteConfirmation"
    >
      <section
        ref="executeConfirmationDialog"
        :class="styles.executeConfirmDialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dissolve-execute-confirm-title"
        tabindex="-1"
        @keydown.esc.stop.prevent="closeExecuteConfirmation"
        @keydown.stop
      >
        <div :class="styles.executeConfirmIcon">
          <Icon :icon="ICON_CONFLICT" />
        </div>
        <div :class="styles.executeConfirmContent">
          <h3 id="dissolve-execute-confirm-title">
            确认解散这些子目录？
          </h3>
          <p>即将移动 <strong>{{ plan.files.length }}</strong> 个文件到<strong>{{ modeDescription.destination }}</strong>，并删除 <strong>{{ plan.directories.length }}</strong> 个成功清空的目录。</p>
          <div :class="styles.executeConfirmWarning">
            <strong>此操作不可撤销</strong>
            <span>确认后会立即开始移动文件和删除空目录。失败分支会安全保留相关目录，但已完成的移动不会自动还原。</span>
          </div>
          <div :class="styles.executeConfirmActions">
            <button class="btn btn-ghost btn-sm" @click="closeExecuteConfirmation">
              返回检查
            </button>
            <button class="btn btn-error btn-sm" @click="execute">
              确认解散
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DissolveDirectoryRef, DissolveExecutionProgress, DissolvePlan, DissolveResult, DissolveScanProgress, DissolveTarget } from '../fileTools'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { ICON_CONFLICT, ICON_DELETE_FOLDER, ICON_DISSOLVE, ICON_DRIVE_FILE_MOVE, ICON_ERROR, ICON_FILE, ICON_FOLDER, ICON_KEEP, ICON_SCAN_FOLDER, ICON_SUCCESS } from '@/icons'
import { clsx } from '@/utils/clsx'
import { showToast } from '@/utils/toast'
import { executeDissolvePlan, scanDissolvePlan } from '../fileTools'
import { refreshFileList } from '../refreshButton'
import { getSelectedItems } from '../selectedItems'
import { buildDissolveConfirmation, buildDissolveResultDetails, describeDissolveMode, failureStageLabel, formatDissolveSnapshotTime, resolveDissolveScope, summarizeDissolveConflicts, summarizeDissolveResult } from './dissolveDialog.utils'

const props = defineProps<{ cid: string, onRefresh?: () => Promise<void> }>()
const emit = defineEmits<{ close: [] }>()
const scope = resolveDissolveScope(getSelectedItems())
const target = ref<DissolveTarget>(scope.mode === 'selected' ? 'self' : 'parent')
const phase = ref<'scanning' | 'ready' | 'confirm' | 'executing' | 'result'>(scope.canScan ? 'scanning' : 'ready')
const plan = shallowRef<DissolvePlan | null>(null)
const result = shallowRef<DissolveResult | null>(null)
const scanError = ref('')
const executeConfirmationOpen = ref(false)
const executeConfirmationDialog = ref<HTMLElement | null>(null)
const scanProgress = reactive<DissolveScanProgress>({ scannedDirectories: 0, discoveredFiles: 0, currentPath: '' })
const executionProgress = reactive<DissolveExecutionProgress>({ completed: 0, total: 0, stage: 'move', path: '' })
let scanController: AbortController | null = null
let scanGeneration = 0
let rootOverride: DissolveDirectoryRef[] | undefined

const modeDescription = computed(() => describeDissolveMode(target.value, scope.mode === 'selected'))
const canExecute = computed(() => !!plan.value && (plan.value.files.length > 0 || plan.value.directories.length > 0))
const snapshotTime = computed(() => plan.value ? formatDissolveSnapshotTime(plan.value.createdAt) : '')
const confirmationLines = computed(() => plan.value ? buildDissolveConfirmation(plan.value) : [])
const conflictSummary = computed(() => summarizeDissolveConflicts(plan.value?.conflicts ?? []))
const summarizedIgnoredFiles = computed(() => {
  const files = plan.value?.ignoredFiles ?? []
  return `${files.slice(0, 4).map(file => file.name).join('、')}${files.length > 4 ? ` 等 ${files.length} 个` : ''}`
})
const resultSummary = computed(() => result.value ? summarizeDissolveResult(result.value) : { tone: 'success' as const, title: '', detail: '' })
const resultDetails = computed(() => result.value
  ? buildDissolveResultDetails(result.value)
  : {
      movedFiles: [],
      deletedDirectories: [],
      hiddenMovedFiles: 0,
      hiddenDeletedDirectories: 0,
    })
const resultSummaryClass = computed(() => {
  return {
    success: 'border-success/30 bg-success/5',
    warning: 'border-warning/30 bg-warning/5',
    error: 'border-error/30 bg-error/5',
  }[resultSummary.value.tone]
})
const executionStageText = computed(() => ({ move: '移动文件', delete: '删除空目录', blocked: '安全保留相关目录' }[executionProgress.stage]))
const footerHint = computed(() => {
  if (phase.value === 'scanning')
    return '扫描阶段不会移动或删除任何项目'
  if (phase.value === 'executing')
    return '正在按确认的快照执行'
  if (phase.value === 'result')
    return resultSummary.value.detail
  if (!plan.value)
    return '没有可执行的目录范围'
  if (!canExecute.value)
    return '当前结构无需解散'
  return plan.value.conflicts.length ? '存在潜在同名冲突，请展开查看后再确认' : '请确认范围和文件去向'
})

onMounted(() => {
  if (scope.canScan)
    void startScan()
})
onBeforeUnmount(() => scanController?.abort())
watch(target, () => {
  if (scope.canScan && phase.value !== 'executing') {
    rootOverride = undefined
    void startScan()
  }
})

async function startScan(override?: DissolveDirectoryRef[]) {
  executeConfirmationOpen.value = false
  scanController?.abort()
  scanController = new AbortController()
  const generation = ++scanGeneration
  if (override)
    rootOverride = override
  phase.value = 'scanning'
  plan.value = null
  result.value = null
  scanError.value = ''
  Object.assign(scanProgress, { scannedDirectories: 0, discoveredFiles: 0, currentPath: '' })
  try {
    const nextPlan = await scanDissolvePlan(props.cid, {
      selectedDirs: rootOverride ?? (scope.mode === 'selected' ? scope.selectedDirectories : undefined),
      ignoredFiles: scope.ignoredFiles,
      target: target.value,
      signal: scanController.signal,
      onProgress: value => Object.assign(scanProgress, value),
    })
    if (generation !== scanGeneration)
      return
    plan.value = nextPlan
    phase.value = 'ready'
  }
  catch (error) {
    if (generation !== scanGeneration || (error instanceof DOMException && error.name === 'AbortError'))
      return
    scanError.value = error instanceof Error ? error.message : String(error)
    phase.value = 'ready'
  }
}

function cancelScan() {
  scanController?.abort()
  scanGeneration += 1
  scanError.value = '扫描已取消，尚未执行任何移动或删除操作'
  phase.value = 'ready'
}
function close() {
  if (phase.value === 'executing')
    return
  if (executeConfirmationOpen.value) {
    closeExecuteConfirmation()
    return
  }
  emit('close')
}
function beginConfirm() {
  phase.value = 'confirm'
}
function cancelConfirm() {
  executeConfirmationOpen.value = false
  phase.value = 'ready'
}
function openExecuteConfirmation() {
  if (!plan.value || !canExecute.value)
    return
  executeConfirmationOpen.value = true
  void nextTick(() => executeConfirmationDialog.value?.focus())
}
function closeExecuteConfirmation() {
  executeConfirmationOpen.value = false
}

async function execute() {
  if (!plan.value || !executeConfirmationOpen.value)
    return
  executeConfirmationOpen.value = false
  phase.value = 'executing'
  executionProgress.completed = 0
  executionProgress.total = 0
  try {
    result.value = await executeDissolvePlan(plan.value, { onProgress: value => Object.assign(executionProgress, value) })
    phase.value = 'result'
    if (result.value.moved > 0 || result.value.deletedDirs > 0) {
      const refreshed = await refreshFileList()
      if (refreshed)
        await props.onRefresh?.()
      else showToast('操作已完成，但列表自动刷新失败，请手动刷新', 'warning')
    }
    showToast(resultSummary.value.detail, result.value.failures.length ? 'warning' : 'success')
  }
  catch (error) {
    showToast(error instanceof Error ? error.message : '解散子目录失败', 'warning')
    phase.value = 'ready'
  }
}

function rescanRemaining() {
  if (!plan.value || !result.value)
    return
  const rootIds = new Set(result.value.failures.map((failure) => {
    return plan.value!.directories.find(dir => dir.id === failure.directoryId)?.rootId ?? failure.directoryId
  }))
  const remainingRoots = plan.value.roots.filter(root => rootIds.has(root.id))
  void startScan([...remainingRoots])
}

const styles = clsx({
  overlay: 'fixed inset-0 z-[2147483400] flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]',
  dialog: 'bg-base-100 flex max-h-[94vh] w-[min(920px,96vw)] flex-col overflow-hidden rounded-2xl shadow-2xl',
  header: 'border-base-300 flex items-start justify-between border-b px-6 py-5',
  heading: 'flex items-center gap-3',
  titleIcon: 'bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl text-2xl',
  title: 'text-base-content m-0 text-xl font-semibold',
  subtitle: 'text-base-content/60 mt-1 text-xs',
  close: 'btn btn-circle btn-ghost btn-sm text-xl',
  body: 'space-y-4 overflow-y-auto px-6 py-5',
  grow: 'min-w-0 flex-1',
  scopeCard: 'border-base-300 bg-base-200 flex items-center gap-3 rounded-xl border p-4 text-sm',
  scopeIcon: 'text-primary size-7 shrink-0',
  scopeBadge: 'badge badge-neutral badge-sm',
  selectedBadge: 'badge badge-primary badge-sm',
  section: 'space-y-3',
  sectionTitle: 'flex items-end justify-between gap-3 text-sm [&>span]:text-xs [&>span]:opacity-55',
  modeGrid: 'grid gap-3 md:grid-cols-2',
  modeCard: 'border-base-300 hover:border-primary/50 flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition',
  modeActive: 'border-primary bg-primary/5 ring-primary/10 ring-4',
  modeDanger: 'border-error bg-error/5 ring-error/10 ring-4',
  modeIcon: 'size-7 shrink-0',
  flowCard: 'border-base-300 grid items-stretch gap-2 rounded-xl border p-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]',
  flowItem: 'bg-base-200 flex min-w-0 flex-col justify-center rounded-lg p-3 text-xs [&>span]:opacity-55 [&>strong]:mt-1 [&>strong]:break-words',
  arrow: 'hidden items-center text-xl opacity-40 md:flex',
  keepHint: 'text-success flex items-center gap-2 text-xs [&>svg]:size-4',
  loadingCard: 'border-primary/20 bg-primary/5 flex min-h-40 items-center gap-5 rounded-xl border p-6 text-sm [&_p]:mt-1 [&_p]:opacity-65 [&_small]:opacity-50',
  loading: 'loading loading-spinner',
  statsGrid: 'grid grid-cols-2 gap-3 md:grid-cols-4',
  stat: 'border-base-300 bg-base-100 [&>svg]:text-primary flex items-center gap-3 rounded-xl border p-3 text-xs [&_strong]:mt-1 [&_strong]:text-base [&>span]:flex [&>span]:flex-col [&>svg]:size-6',
  detailsGrid: 'grid gap-3 md:grid-cols-2',
  details: 'border-base-300 [&_li_svg]:text-warning rounded-xl border p-3 text-xs [&_li]:flex [&_li]:items-center [&_li]:gap-2 [&_li_svg]:size-4 [&_ul]:mt-2 [&_ul]:max-h-36 [&_ul]:space-y-1 [&_ul]:overflow-auto [&>summary]:cursor-pointer [&>summary]:font-semibold',
  conflictItem: 'border-warning/20 mt-2 flex flex-col rounded-lg border p-2 [&>small]:break-all [&>small]:opacity-55 [&>span]:opacity-65',
  blockingAlert: 'alert alert-error text-sm',
  errorAlert: 'alert alert-error text-sm',
  infoAlert: 'alert alert-info text-xs',
  conflictAlert: 'alert alert-warning text-sm',
  dangerAlert: 'border-error/30 bg-error/10 text-error flex items-start gap-3 rounded-xl border p-4 text-sm [&_p]:mt-1 [&_p]:text-xs',
  snapshotNotice: 'border-info/30 bg-info/10 text-info-content flex items-center gap-3 rounded-xl border p-3 text-xs',
  confirmCard: 'border-error/30 bg-error/5 space-y-3 rounded-xl border p-4 text-sm [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5',
  confirmTitle: 'text-error flex items-center gap-2 font-semibold [&>svg]:size-5',
  confirmHint: 'border-base-300 bg-base-100 rounded-lg border p-3 text-xs opacity-70',
  executionCard: 'border-primary/30 bg-primary/5 space-y-3 rounded-xl border p-5 text-sm [&_p]:truncate [&_p]:text-xs [&_small]:opacity-55 [&>div]:flex [&>div]:justify-between',
  resultCard: 'space-y-4 rounded-xl border p-5',
  resultHeader: 'flex items-start gap-3 [&_p]:mt-1 [&_p]:text-xs [&>svg]:size-8',
  resultStats: '[&>span]:bg-base-100 grid grid-cols-2 gap-2 text-xs md:grid-cols-4 [&_b]:ml-1 [&>span]:rounded-lg [&>span]:p-3',
  resultDetails: 'border-base-300 rounded-lg border p-3 text-xs [&>summary]:cursor-pointer [&>summary]:font-semibold',
  resultDetailsSummary: '[&>b]:badge [&>b]:badge-outline [&>b]:badge-sm [&_svg]:text-primary flex items-center justify-between gap-3 [&_svg]:size-5 [&>span]:flex [&>span]:items-center [&>span]:gap-2',
  resultList: 'border-base-300 mt-3 max-h-72 divide-y overflow-auto rounded-lg border',
  resultListItem: 'border-base-300 grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(100px,0.6fr)] items-center gap-2 p-2 [&>b]:opacity-40 [&>span]:min-w-0 [&>span]:break-all',
  deletedResultItem: 'border-base-300 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 p-2 [&>span]:min-w-0 [&>span]:break-all',
  resultListIcon: 'text-primary size-4 shrink-0',
  resultMore: 'bg-base-200 mt-2 rounded-lg p-2 text-center text-[11px] opacity-65',
  failureItem: 'border-base-300 mt-2 grid grid-cols-[auto_1fr] gap-x-2 rounded-lg border p-2 [&>small]:col-span-2 [&>small]:mt-1 [&>small]:opacity-60',
  failureBadge: 'badge badge-warning badge-xs',
  executeConfirmOverlay: 'fixed inset-0 z-[2147483500] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm',
  executeConfirmDialog: 'border-error/30 bg-base-100 flex w-[min(520px,94vw)] items-start gap-4 rounded-2xl border p-6 shadow-2xl outline-none',
  executeConfirmIcon: 'bg-error/10 text-error flex size-12 shrink-0 items-center justify-center rounded-full [&>svg]:size-7',
  executeConfirmContent: 'min-w-0 flex-1 space-y-4 text-sm [&>h3]:text-lg [&>h3]:font-semibold [&>p]:leading-6',
  executeConfirmWarning: 'border-error/30 bg-error/10 text-error flex flex-col gap-1 rounded-xl border p-3 text-xs [&>strong]:text-sm',
  executeConfirmActions: 'flex justify-end gap-2',
  footer: 'border-base-300 flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4',
  footerHint: 'text-base-content/55 max-w-xl text-xs',
  actions: 'flex items-center gap-2',
})
</script>

<style module>
/* 样式由 Shadow DOM 内注入的 Tailwind/DaisyUI 主题提供。 */
</style>
