<template>
  <div :class="styles.overlay" @click.self="close">
    <section
      :class="styles.dialog"
      @keydown="stopEditorEvent"
      @keyup="stopEditorEvent"
      @keypress="stopEditorEvent"
      @beforeinput="stopEditorEvent"
      @input="stopEditorEvent"
      @copy="stopEditorEvent"
      @cut="stopEditorEvent"
      @paste="stopEditorEvent"
      @contextmenu="stopEditorEvent"
      @compositionstart="stopEditorEvent"
      @compositionupdate="stopEditorEvent"
      @compositionend="stopEditorEvent"
    >
      <header :class="styles.header">
        <div :class="styles.heading">
          <span :class="styles.titleIcon"><Icon :icon="ICON_BATCH_RENAME" /></span>
          <div>
            <h2 :class="styles.title">
              批量重命名
            </h2>
            <p :class="styles.subtitle">
              组合规则、实时检查差异，并在执行前确认最终影响
            </p>
          </div>
        </div>
        <button :class="styles.close" :disabled="phase === 'executing'" title="关闭" @click="close">
          ×
        </button>
      </header>

      <main :class="styles.body">
        <div v-if="phase === 'loading'" :class="styles.loadingCard">
          <span class="loading loading-spinner loading-lg text-primary" />
          <div><strong>正在读取当前目录</strong><p>正在获取完整文件与文件夹列表，用于准确检查重名冲突…</p></div>
        </div>
        <div v-else-if="loadError" :class="styles.errorAlert">
          <Icon :icon="ICON_ERROR" class="size-6 shrink-0" />
          <div><strong>无法加载重命名范围</strong><p>{{ loadError }}</p></div>
        </div>

        <template v-else-if="scope">
          <section :class="styles.scopeCard">
            <Icon :icon="scope.selectedMode ? ICON_PREVIEW : ICON_FOLDER" :class="styles.scopeIcon" />
            <div :class="styles.grow">
              <strong>{{ scopeTitle }}</strong>
              <p>{{ scopeDetail }}</p>
            </div>
            <span :class="scope.selectedMode ? styles.selectedBadge : styles.scopeBadge">
              {{ scope.selectedMode ? '勾选范围' : '当前目录' }}
            </span>
          </section>

          <section :class="styles.statsGrid">
            <div :class="styles.stat">
              <Icon :icon="ICON_PREVIEW" /><span>处理总数<strong>{{ stats.total }}</strong></span>
            </div>
            <div :class="styles.stat">
              <Icon :icon="ICON_FILE" /><span>文件<strong>{{ stats.files }}</strong></span>
            </div>
            <div :class="styles.stat">
              <Icon :icon="ICON_FOLDER" /><span>文件夹<strong>{{ stats.folders }}</strong></span>
            </div>
            <div :class="styles.stat">
              <Icon :icon="ICON_BATCH_RENAME" /><span>实际改名<strong>{{ stats.ready }}</strong></span>
            </div>
            <div :class="[styles.stat, stats.conflicts + stats.invalid > 0 && styles.statWarning]">
              <Icon :icon="ICON_CONFLICT" /><span>需要注意<strong>{{ stats.conflicts + stats.invalid }}</strong></span>
            </div>
          </section>

          <template v-if="phase === 'ready'">
            <section :class="styles.flowCard">
              <div :class="styles.flowTitle">
                <Icon :icon="ICON_RULES" /><span><strong>当前转换流程</strong><small>规则按从左到右顺序依次应用</small></span>
              </div>
              <div :class="styles.flowSteps">
                <template v-for="(step, index) in ruleFlow" :key="step.key">
                  <div :class="[styles.flowStep, step.active && styles.flowStepActive]" :title="step.detail">
                    <span>{{ index + 1 }}</span><div><strong>{{ step.label }}</strong><small>{{ step.detail }}</small></div>
                  </div>
                  <span v-if="index < ruleFlow.length - 1" :class="styles.flowArrow">→</span>
                </template>
              </div>
            </section>

            <section :class="styles.workspace">
              <aside :class="styles.rulesPanel">
                <div :class="styles.panelHeader">
                  <span><Icon :icon="ICON_RULES" /> 规则设置</span><small>{{ activeRuleCount }} 个自定义步骤生效</small>
                </div>

                <section :class="styles.presetCard">
                  <div :class="styles.cardTitle">
                    <strong>常用方案</strong><small>只填充规则，不会自动执行</small>
                  </div>
                  <div :class="styles.presetGrid">
                    <button v-for="preset in presets" :key="preset.id" type="button" class="btn btn-ghost btn-xs border-base-300 border" :title="preset.description" @click="usePreset(preset.id)">
                      {{ preset.label }}
                    </button>
                  </div>
                </section>

                <section :class="[styles.ruleCard, rules.find && styles.ruleCardActive]">
                  <div :class="styles.cardTitle">
                    <strong>1. 查找与替换</strong><span :class="rules.find ? styles.activeBadge : styles.inactiveBadge">{{ rules.find ? '已启用' : '未启用' }}</span>
                  </div>
                  <div :class="styles.field">
                    <div :class="styles.fieldLabel">
                      <label for="batch-rename-find">查找内容</label><button v-if="scope.targets.length === 1" type="button" :class="styles.fillSingle" title="填入当前项目的原名称；开启扩展名保护时不含扩展名" @click="fillFindText(scope.targets[0]!)">
                        填入原名称
                      </button>
                    </div>
                    <input id="batch-rename-find" ref="findInput" v-model="rules.find" class="input input-bordered input-sm" placeholder="例如：旧标题">
                  </div>
                  <label :class="styles.field"><span>替换为</span><input v-model="rules.replacement" class="input input-bordered input-sm" placeholder="留空表示删除匹配内容"></label>
                  <div :class="styles.inlineChecks">
                    <label><input v-model="rules.useRegex" type="checkbox" class="checkbox checkbox-xs"> 正则表达式</label><label><input v-model="rules.caseSensitive" type="checkbox" class="checkbox checkbox-xs"> 区分大小写</label>
                  </div>
                  <p :class="styles.cardHint">
                    {{ rules.useRegex ? '按 JavaScript 正则全局替换；无效表达式会在预览中标红。' : '对名称中所有匹配文字执行替换。' }}
                  </p>
                </section>

                <section :class="[styles.ruleCard, (rules.prefix || rules.suffix) && styles.ruleCardActive]">
                  <div :class="styles.cardTitle">
                    <strong>2. 添加文字</strong><span :class="rules.prefix || rules.suffix ? styles.activeBadge : styles.inactiveBadge">{{ rules.prefix || rules.suffix ? '已启用' : '未启用' }}</span>
                  </div>
                  <div :class="styles.twoColumns">
                    <label :class="styles.field"><span>前缀</span><input v-model="rules.prefix" class="input input-bordered input-sm" placeholder="添加到名称开头"></label><label :class="styles.field"><span>后缀</span><input v-model="rules.suffix" class="input input-bordered input-sm" placeholder="添加到名称结尾"></label>
                  </div>
                </section>

                <section :class="[styles.ruleCard, rules.numbering.enabled && styles.ruleCardActive]">
                  <div :class="styles.cardTitle">
                    <label :class="styles.switchLabel"><input v-model="rules.numbering.enabled" type="checkbox" class="toggle toggle-primary toggle-sm"> <strong>3. 序号</strong></label><span :class="rules.numbering.enabled ? styles.activeBadge : styles.inactiveBadge">{{ rules.numbering.enabled ? '已启用' : '未启用' }}</span>
                  </div>
                  <div :class="styles.numberGrid">
                    <label :class="styles.field"><span>起始</span><input v-model.number="rules.numbering.start" :disabled="!rules.numbering.enabled" type="number" class="input input-bordered input-xs"></label><label :class="styles.field"><span>步长</span><input v-model.number="rules.numbering.step" :disabled="!rules.numbering.enabled" type="number" class="input input-bordered input-xs"></label><label :class="styles.field"><span>位数</span><input v-model.number="rules.numbering.padding" :disabled="!rules.numbering.enabled" type="number" min="1" max="12" class="input input-bordered input-xs"></label>
                  </div>
                  <label :class="styles.field"><span>位置</span><select v-model="rules.numbering.position" :disabled="!rules.numbering.enabled" class="select select-bordered select-sm"><option value="prefix">名称前</option><option value="suffix">名称后</option><option value="template">仅使用名称格式中的 {index}</option></select></label>
                  <p :class="styles.cardHint">
                    预览序号：{{ numberingExample }}
                  </p>
                </section>

                <section :class="styles.ruleCard">
                  <div :class="styles.cardTitle">
                    <strong>4. 扩展名与冲突</strong><span :class="styles.activeBadge">安全设置</span>
                  </div>
                  <label :class="styles.extensionToggle"><input v-model="rules.preserveExtension" type="checkbox" class="toggle toggle-primary toggle-sm"><span><strong>保留文件扩展名</strong><small>推荐开启；文件夹始终处理完整名称</small></span></label>
                  <div :class="styles.policyGrid">
                    <label v-for="policy in conflictPolicies" :key="policy.value" :class="[styles.policyCard, conflictPolicy === policy.value && styles.policyActive]"><input v-model="conflictPolicy" type="radio" :value="policy.value" class="radio radio-primary radio-xs"><span><strong>{{ policy.label }}</strong><small>{{ policy.description }}</small></span></label>
                  </div>
                </section>

                <details :class="[styles.advanced, rules.template !== '{name}' && styles.ruleCardActive]">
                  <summary :class="styles.advancedSummary">
                    <span><strong>名称格式（高级）</strong><small>重新排列名称、序号或扩展名</small></span>
                  </summary>
                  <div :class="styles.advancedContent">
                    <p :class="styles.cardHint">
                      通常保持 <code>{name}</code> 即可。处理顺序为：替换 → 名称格式 → 前后缀 → 序号 → 扩展名。
                    </p>
                    <label :class="styles.field"><span>名称格式</span><input v-model="rules.template" class="input input-bordered input-sm" placeholder="{name}"></label>
                    <div :class="styles.examples">
                      <button v-for="example in templateExamples" :key="example.template" type="button" class="btn btn-ghost btn-xs border-base-300 border" :title="example.description" @click="applyTemplate(example.template)">
                        {{ example.label }}
                      </button>
                    </div>
                    <div :class="styles.tokens">
                      <span><code>{name}</code> 替换后名称</span><span><code>{original}</code> 原名称</span><span><code>{index}</code> 序号</span><span><code>{ext}</code> 扩展名</span>
                    </div>
                    <p v-if="firstPreviewRow" :class="styles.liveExample">
                      当前效果：{{ firstPreviewRow.name }} → <strong>{{ firstPreviewRow.newName }}</strong>
                    </p>
                  </div>
                </details>
              </aside>

              <section :class="styles.previewPanel">
                <div :class="styles.panelHeader">
                  <span><Icon :icon="ICON_PREVIEW" /> 实时预览</span><small>点击原名称可填入“查找内容”</small>
                </div>
                <div :class="styles.previewToolbar">
                  <label :class="styles.searchBox"><Icon :icon="ICON_SEARCH" /><input v-model="previewQuery" class="input input-ghost input-sm" placeholder="搜索原名称或新名称"></label>
                  <div :class="styles.filters">
                    <button v-for="filter in previewFilters" :key="filter.value" type="button" class="btn btn-xs" :class="[previewFilter === filter.value ? 'btn-primary' : 'btn-ghost']" @click="previewFilter = filter.value">
                      {{ filter.label }} <span>{{ filter.count }}</span>
                    </button>
                  </div>
                </div>
                <div v-if="visibleRows.length" :class="styles.previewTable">
                  <div :class="styles.tableHead">
                    <span>类型</span><span>原名称</span><span /><span>新名称</span><span>状态</span>
                  </div>
                  <div :class="styles.previewList">
                    <div v-for="item in visibleRowsWithDiff" :key="item.row.id" :class="[styles.previewRow, statusClass(item.row.status)]">
                      <div :class="styles.typeCell">
                        <Icon :icon="item.row.isFolder ? ICON_FOLDER : ICON_FILE" :class="item.row.isFolder ? styles.folderIcon : styles.fileIcon" /><span>{{ item.row.isFolder ? '文件夹' : '文件' }}</span>
                      </div>
                      <button type="button" :class="styles.nameCell" title="点击填入查找内容；开启扩展名保护时不含扩展名" @click="fillFindText(item.row)">
                        <span>{{ item.diff.prefix }}</span><mark v-if="item.diff.originalChanged" :class="styles.removedText">{{ item.diff.originalChanged }}</mark><span>{{ item.diff.suffix }}</span>
                      </button>
                      <span :class="styles.renameArrow">→</span>
                      <div :class="styles.nameCell" :title="item.row.newName">
                        <span>{{ item.diff.prefix }}</span><mark v-if="item.diff.renamedChanged" :class="styles.addedText">{{ item.diff.renamedChanged }}</mark><span>{{ item.diff.suffix }}</span>
                      </div>
                      <div :class="styles.statusCell">
                        <span :class="styles.statusBadge">{{ statusLabel(item.row.status) }}</span><small v-if="item.row.reason">{{ item.row.reason }}</small><small v-if="item.row.autoAdjusted">自动避让冲突</small>
                      </div>
                    </div>
                  </div>
                  <p v-if="filteredRows.length > visibleRows.length" :class="styles.more">
                    仅展示前 {{ visibleRows.length }} 项，执行仍包含全部 {{ preview.readyRows.length }} 个可执行项目。
                  </p>
                </div>
                <div v-else :class="styles.emptyState">
                  <Icon :icon="ICON_PREVIEW" /><strong>没有符合当前筛选的项目</strong><p>可以清空搜索或切换状态筛选。</p>
                </div>
              </section>
            </section>
          </template>

          <section v-else-if="phase === 'confirm'" :class="styles.confirmLayout">
            <div :class="styles.confirmCard">
              <div :class="styles.confirmTitle">
                <Icon :icon="ICON_BATCH_RENAME" /><span><strong>确认执行批量重命名</strong><small>请最后检查实际执行数量和冲突策略</small></span>
              </div><ul>
                <li v-for="line in confirmationLines" :key="line">
                  {{ line }}
                </li>
              </ul><div v-if="stats.conflicts || stats.invalid" :class="styles.confirmWarning">
                <Icon :icon="ICON_CONFLICT" /><span>冲突或无效项目不会被错误提交；具体行为按上方冲突策略执行。</span>
              </div>
            </div>
            <div :class="styles.confirmSamples">
              <strong>即将执行的示例</strong><div v-for="row in preview.readyRows.slice(0, 8)" :key="row.id">
                <span>{{ row.name }}</span><b>→</b><span>{{ row.newName }}</span>
              </div><small v-if="preview.readyRows.length > 8">另有 {{ preview.readyRows.length - 8 }} 项未在此处展开</small>
            </div>
          </section>

          <section v-else-if="phase === 'executing'" :class="styles.executionCard">
            <div :class="styles.executionHeader">
              <span class="loading loading-spinner loading-lg text-primary" /><div><strong>正在执行批量重命名</strong><p>{{ progress.current }}</p></div><span>{{ progress.completed }}/{{ progress.total }}</span>
            </div>
            <progress class="progress progress-primary w-full" :value="progress.completed" :max="Math.max(1, progress.total)" />
            <div :class="styles.executionStats">
              <span>成功 <b>{{ progress.succeeded }}</b></span><span>失败 <b>{{ progress.failed }}</b></span><span>待处理 <b>{{ Math.max(0, progress.total - progress.completed) }}</b></span>
            </div>
            <p :class="styles.executionHint">
              整体请求失败时会自动拆分定位单项错误；已完成项目不会重复提交。
            </p>
          </section>

          <section v-else-if="phase === 'result' && result" :class="[styles.resultCard, result.failed.length ? styles.resultWarning : styles.resultSuccess]">
            <div :class="styles.resultHeader">
              <Icon :icon="result.failed.length ? ICON_CONFLICT : ICON_SUCCESS" /><div><strong>{{ resultTitle }}</strong><p>{{ resultDetail }}</p></div>
            </div>
            <div :class="styles.resultStats">
              <span>成功 <b>{{ result.succeeded.length }}</b></span><span>失败 <b>{{ result.failed.length }}</b></span><span>未变化 <b>{{ stats.unchanged }}</b></span><span>冲突/无效 <b>{{ stats.conflicts + stats.invalid }}</b></span>
            </div>
            <details v-if="result.failed.length" :class="styles.resultDetails" open>
              <summary>失败明细（{{ result.failed.length }}）</summary><div v-for="item in result.failed" :key="item.id" :class="styles.resultItem">
                <span :class="styles.failureBadge">失败</span><strong>{{ item.name }}</strong><small>{{ item.error }}</small>
              </div>
            </details>
            <details v-if="result.succeeded.length" :class="styles.resultDetails">
              <summary>成功明细（{{ result.succeeded.length }}）</summary><div v-for="item in result.succeeded.slice(0, 200)" :key="item.id" :class="styles.successItem">
                <span>{{ item.name }}</span><b>→</b><span>{{ item.newName }}</span>
              </div>
            </details>
          </section>
        </template>
      </main>

      <footer :class="styles.footer">
        <span :class="styles.footerHint">{{ footerHint }}</span>
        <div :class="styles.actions">
          <button v-if="phase === 'confirm'" class="btn btn-ghost btn-sm" @click="phase = 'ready'">
            返回修改
          </button>
          <button v-else class="btn btn-ghost btn-sm" :disabled="phase === 'executing'" @click="close">
            取消
          </button>
          <button v-if="phase === 'ready'" class="btn btn-primary btn-sm" :disabled="!preview.canExecute" @click="phase = 'confirm'">
            检查并执行
          </button>
          <button v-else-if="phase === 'confirm'" class="btn btn-primary btn-sm" @click="execute">
            确认执行 {{ preview.readyRows.length }} 项
          </button>
          <button v-else-if="phase === 'result'" class="btn btn-primary btn-sm" @click="close">
            完成
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { BatchRenameExecutionResult, BatchRenameItem, BatchRenamePreview, BatchRenameProgress, BatchRenameRules, BatchRenameScope, RenameConflictPolicy, RenamePreviewStatus } from '../batchRename'
import type { BatchRenamePresetId, BatchRenamePreviewFilter } from './batchRenameDialog.utils'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onMounted, reactive, ref, shallowRef } from 'vue'
import { ICON_BATCH_RENAME, ICON_CONFLICT, ICON_ERROR, ICON_FILE, ICON_FOLDER, ICON_PREVIEW, ICON_RULES, ICON_SEARCH, ICON_SUCCESS } from '@/icons'
import { clsx } from '@/utils/clsx'
import { showToast } from '@/utils/toast'
import { buildBatchRenamePreview, DEFAULT_BATCH_RENAME_RULES, executeBatchRename, loadBatchRenameScope } from '../batchRename'
import { refreshFileList } from '../refreshButton'
import { applyBatchRenamePreset, BATCH_RENAME_PRESETS, BATCH_RENAME_TEMPLATE_EXAMPLES, buildBatchRenameConfirmation, buildBatchRenameFlow, buildBatchRenameNameDiff, buildBatchRenameStats, filterBatchRenameRows, getFindTextFromOriginal, stopBatchRenameEditorEvent } from './batchRenameDialog.utils'

const props = defineProps<{ cid: string, onRefresh?: () => Promise<void> }>()
const emit = defineEmits<{ close: [] }>()
const templateExamples = BATCH_RENAME_TEMPLATE_EXAMPLES
const presets = BATCH_RENAME_PRESETS
const stopEditorEvent = stopBatchRenameEditorEvent
const findInput = ref<HTMLInputElement | null>(null)
const phase = ref<'loading' | 'ready' | 'confirm' | 'executing' | 'result'>('loading')
const loadError = ref('')
const scope = shallowRef<BatchRenameScope | null>(null)
const conflictPolicy = ref<RenameConflictPolicy>('block')
const rules = reactive<BatchRenameRules>({ ...DEFAULT_BATCH_RENAME_RULES, numbering: { ...DEFAULT_BATCH_RENAME_RULES.numbering } })
const previewQuery = ref('')
const previewFilter = ref<BatchRenamePreviewFilter>('all')
const progress = reactive<BatchRenameProgress>({ completed: 0, total: 0, succeeded: 0, failed: 0, current: '' })
const result = shallowRef<BatchRenameExecutionResult | null>(null)
const emptyPreview: BatchRenamePreview = { rows: [], readyRows: [], invalidCount: 0, conflictCount: 0, unchangedCount: 0, canExecute: false }

const preview = computed(() => scope.value ? buildBatchRenamePreview(scope.value, rules, conflictPolicy.value) : emptyPreview)
const stats = computed(() => scope.value ? buildBatchRenameStats(scope.value, preview.value) : { total: 0, files: 0, folders: 0, ready: 0, readyFiles: 0, readyFolders: 0, unchanged: 0, conflicts: 0, invalid: 0, autoAdjusted: 0 })
const ruleFlow = computed(() => buildBatchRenameFlow(rules))
const activeRuleCount = computed(() => ruleFlow.value.filter(step => step.active && step.key !== 'extension').length)
const firstPreviewRow = computed(() => preview.value.rows[0] ?? null)
const filteredRows = computed(() => filterBatchRenameRows(preview.value.rows, previewQuery.value, previewFilter.value))
const visibleRows = computed(() => filteredRows.value.slice(0, 500))
const visibleRowsWithDiff = computed(() => visibleRows.value.map(row => ({ row, diff: buildBatchRenameNameDiff(row.name, row.newName) })))
const scopeTitle = computed(() => scope.value?.selectedMode ? `已勾选 ${scope.value.targets.length} 项` : `当前目录全部 ${scope.value?.targets.length ?? 0} 项`)
const scopeDetail = computed(() => scope.value?.selectedMode ? '仅重命名当前勾选项目；单选与文件夹均受支持' : '当前没有勾选项目，将处理当前目录全部直接子项，不进入下级目录')
const numberingExample = computed(() => {
  const values = Array.from({ length: 3 }, (_, index) => rules.numbering.start + index * rules.numbering.step)
  return values.map(value => String(value).padStart(Math.max(1, rules.numbering.padding), '0')).join('、')
})
const confirmationLines = computed(() => buildBatchRenameConfirmation(stats.value, conflictPolicy.value))
const previewFilters = computed(() => [
  { value: 'all' as const, label: '全部', count: stats.value.total },
  { value: 'ready' as const, label: '可执行', count: stats.value.ready },
  { value: 'unchanged' as const, label: '未变化', count: stats.value.unchanged },
  { value: 'conflict' as const, label: '冲突', count: stats.value.conflicts },
  { value: 'invalid' as const, label: '无效', count: stats.value.invalid },
])
const conflictPolicies: Array<{ value: RenameConflictPolicy, label: string, description: string }> = [
  { value: 'block', label: '阻止执行', description: '存在冲突时不提交任何项目' },
  { value: 'skip', label: '跳过冲突', description: '冲突项不提交，继续其他项目' },
  { value: 'auto-suffix', label: '自动避让', description: '在扩展名前追加 (1)、(2)' },
]
const resultTitle = computed(() => result.value?.failed.length ? '批量重命名部分完成' : '批量重命名完成')
const resultDetail = computed(() => result.value ? `成功 ${result.value.succeeded.length} 项，失败 ${result.value.failed.length} 项；另有 ${stats.value.unchanged} 项未变化、${stats.value.conflicts} 项冲突、${stats.value.invalid} 项无效` : '')
const footerHint = computed(() => {
  if (phase.value === 'executing')
    return `正在处理 ${progress.current || '重命名计划'}`
  if (phase.value === 'confirm')
    return '尚未发送请求，可返回继续修改规则'
  if (phase.value === 'result')
    return resultDetail.value
  if (!preview.value.canExecute) {
    if (stats.value.invalid)
      return '存在无效名称，请修正规则后再执行'
    if (conflictPolicy.value === 'block' && stats.value.conflicts)
      return '当前策略会阻止冲突，请修改名称或更换冲突策略'
    return '至少需要一项名称发生有效变化'
  }
  return `将重命名 ${stats.value.ready} 项；执行前还会显示最终确认摘要`
})

onMounted(async () => {
  try {
    scope.value = await loadBatchRenameScope(props.cid)
  }
  catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  }
  finally {
    phase.value = 'ready'
  }
})

function close() {
  if (phase.value !== 'executing')
    emit('close')
}
function fillFindText(item: BatchRenameItem) {
  rules.find = getFindTextFromOriginal(item, rules.preserveExtension)
  void nextTick(() => {
    findInput.value?.focus()
    findInput.value?.select()
  })
}
function applyTemplate(template: string) {
  rules.template = template
}
function usePreset(preset: BatchRenamePresetId) {
  const next = applyBatchRenamePreset(rules, preset)
  Object.assign(rules, next)
  rules.numbering = { ...next.numbering }
  if (preset === 'reset')
    conflictPolicy.value = 'block'
}
function statusLabel(status: RenamePreviewStatus) {
  return { ready: '可执行', unchanged: '未变化', conflict: '冲突', invalid: '无效' }[status]
}

async function execute() {
  if (!preview.value.canExecute)
    return
  phase.value = 'executing'
  result.value = null
  Object.assign(progress, { completed: 0, total: preview.value.readyRows.length, succeeded: 0, failed: 0, current: '正在准备…' })
  try {
    result.value = await executeBatchRename(preview.value.readyRows, value => Object.assign(progress, value))
    phase.value = 'result'
    if (result.value.succeeded.length) {
      const refreshed = await refreshFileList()
      if (refreshed)
        await props.onRefresh?.()
      else showToast('重命名成功，但列表刷新失败，请手动刷新', 'warning')
    }
    showToast(resultDetail.value, result.value.failed.length ? 'warning' : 'success')
  }
  catch (error) {
    showToast(error instanceof Error ? error.message : '批量重命名失败', 'warning')
    phase.value = 'ready'
  }
}

const styles = clsx({
  overlay: 'fixed inset-0 z-[2147483400] flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]',
  dialog: 'bg-base-100 flex max-h-[96vh] w-[min(1180px,97vw)] flex-col overflow-hidden rounded-2xl shadow-2xl',
  header: 'border-base-300 flex items-start justify-between border-b px-6 py-5',
  heading: 'flex items-center gap-3',
  titleIcon: 'bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl text-2xl',
  title: 'text-base-content m-0 text-xl font-semibold',
  subtitle: 'text-base-content/60 mt-1 text-xs',
  close: 'btn btn-circle btn-ghost btn-sm text-xl',
  body: 'space-y-4 overflow-y-auto px-6 py-5',
  grow: 'min-w-0 flex-1',
  loadingCard: 'border-primary/20 bg-primary/5 flex min-h-48 items-center justify-center gap-5 rounded-xl border p-6 text-sm [&_p]:mt-1 [&_p]:opacity-60',
  errorAlert: 'alert alert-error text-sm',
  scopeCard: 'border-base-300 bg-base-200 flex items-center gap-3 rounded-xl border p-4 text-sm',
  scopeIcon: 'text-primary size-7 shrink-0',
  scopeBadge: 'badge badge-neutral badge-sm',
  selectedBadge: 'badge badge-primary badge-sm',
  statsGrid: 'grid grid-cols-2 gap-3 md:grid-cols-5',
  stat: 'border-base-300 bg-base-100 [&>svg]:text-primary flex items-center gap-3 rounded-xl border p-3 text-xs [&_strong]:mt-1 [&_strong]:text-base [&>span]:flex [&>span]:flex-col [&>svg]:size-6',
  statWarning: 'border-warning/40 bg-warning/5 [&>svg]:text-warning',
  flowCard: 'border-base-300 space-y-3 rounded-xl border p-4',
  flowTitle: '[&>svg]:text-primary flex items-center gap-3 text-sm [&_small]:opacity-55 [&>span]:flex [&>span]:flex-col [&>svg]:size-6',
  flowSteps: 'flex items-stretch gap-2 overflow-x-auto pb-1',
  flowStep: 'bg-base-200 flex min-w-36 flex-1 items-center gap-2 rounded-lg border border-transparent p-2 text-xs opacity-50',
  flowStepActive: 'border-primary/30 bg-primary/5 opacity-100',
  flowArrow: 'flex items-center opacity-35',
  workspace: 'grid min-h-0 gap-4 xl:grid-cols-[390px_minmax(0,1fr)]',
  rulesPanel: 'space-y-3',
  previewPanel: 'border-base-300 flex min-h-[560px] min-w-0 flex-col overflow-hidden rounded-xl border',
  panelHeader: 'bg-base-200 [&_svg]:text-primary flex items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&_small]:font-normal [&_small]:opacity-55 [&_svg]:size-5 [&>span]:flex [&>span]:items-center [&>span]:gap-2',
  presetCard: 'border-base-300 space-y-2 rounded-xl border p-3',
  presetGrid: 'flex flex-wrap gap-2',
  ruleCard: 'border-base-300 space-y-3 rounded-xl border p-4 transition',
  ruleCardActive: 'border-primary/40 bg-primary/5',
  cardTitle: 'flex items-center justify-between gap-2 text-sm [&_small]:text-xs [&_small]:font-normal [&_small]:opacity-55',
  activeBadge: 'badge badge-primary badge-xs',
  inactiveBadge: 'badge badge-ghost badge-xs',
  field: 'text-base-content/70 flex min-w-0 flex-col gap-1 text-xs',
  fieldLabel: 'flex min-h-5 items-center justify-between gap-2',
  fillSingle: 'btn btn-link btn-xs h-auto min-h-0 px-0 text-[11px]',
  inlineChecks: 'text-base-content/70 flex flex-wrap gap-4 text-xs [&>label]:flex [&>label]:cursor-pointer [&>label]:items-center [&>label]:gap-2',
  cardHint: 'text-base-content/55 text-xs leading-5',
  twoColumns: 'grid grid-cols-2 gap-2',
  switchLabel: 'flex cursor-pointer items-center gap-2',
  numberGrid: 'grid grid-cols-3 gap-2',
  extensionToggle: 'bg-base-200 flex cursor-pointer items-center gap-3 rounded-lg p-3 text-xs [&_small]:opacity-55 [&>span]:flex [&>span]:flex-col',
  policyGrid: 'grid gap-2',
  policyCard: 'border-base-300 flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-xs [&_small]:opacity-55 [&>span]:flex [&>span]:flex-col',
  policyActive: 'border-primary bg-primary/5',
  advanced: 'collapse-arrow border-base-300 bg-base-100 collapse border',
  advancedSummary: 'collapse-title min-h-0 px-4 py-3 text-sm [&_small]:text-xs [&_small]:font-normal [&_small]:opacity-55 [&>span]:flex [&>span]:flex-col',
  advancedContent: 'collapse-content space-y-3 px-4',
  examples: 'flex flex-wrap gap-2',
  tokens: 'bg-base-200 grid grid-cols-2 gap-2 rounded-lg p-3 text-xs',
  liveExample: 'border-primary/20 bg-primary/5 truncate rounded-lg border p-3 text-xs',
  previewToolbar: 'border-base-300 space-y-2 border-b p-3',
  searchBox: 'border-base-300 flex items-center gap-2 rounded-lg border px-2 [&>input]:w-full [&>svg]:size-5 [&>svg]:opacity-45',
  filters: 'flex flex-wrap gap-1 [&_button_span]:opacity-60',
  previewTable: 'flex min-h-0 flex-1 flex-col',
  tableHead: 'bg-base-200/70 grid grid-cols-[76px_minmax(120px,1fr)_24px_minmax(120px,1fr)_110px] gap-2 px-3 py-2 text-[11px] font-semibold opacity-65',
  previewList: 'max-h-[650px] overflow-auto',
  previewRow: 'border-base-300 grid grid-cols-[76px_minmax(120px,1fr)_24px_minmax(120px,1fr)_110px] items-center gap-2 border-t px-3 py-2 text-xs',
  typeCell: 'flex items-center gap-1 [&>span]:text-[10px] [&>span]:opacity-55 [&>svg]:size-5',
  folderIcon: 'text-warning',
  fileIcon: 'text-info',
  nameCell: 'text-base-content min-w-0 truncate border-0 bg-transparent p-0 text-left',
  renameArrow: 'text-center opacity-35',
  removedText: 'bg-error/15 text-error rounded px-0.5 line-through',
  addedText: 'bg-success/20 text-success rounded px-0.5 font-semibold',
  statusCell: 'flex min-w-0 flex-col items-start gap-1 [&_small]:max-w-full [&_small]:truncate [&_small]:text-[10px]',
  statusBadge: 'badge badge-outline badge-xs',
  ready: 'bg-success/5',
  unchanged: 'opacity-55',
  conflict: 'bg-warning/10 text-warning-content',
  invalid: 'bg-error/10 text-error',
  more: 'text-base-content/50 p-3 text-center text-xs',
  emptyState: '[&>svg]:text-primary flex flex-1 flex-col items-center justify-center p-10 text-center [&>p]:mt-1 [&>p]:text-xs [&>p]:opacity-55 [&>svg]:size-10',
  confirmLayout: 'grid gap-4 lg:grid-cols-[1fr_1fr]',
  confirmCard: 'border-primary/30 bg-primary/5 space-y-4 rounded-xl border p-5 text-sm [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5',
  confirmTitle: '[&>svg]:text-primary flex items-center gap-3 [&_small]:text-xs [&_small]:font-normal [&_small]:opacity-55 [&>span]:flex [&>span]:flex-col [&>svg]:size-8',
  confirmWarning: 'border-warning/30 bg-warning/10 [&>svg]:text-warning flex items-center gap-2 rounded-lg border p-3 text-xs [&>svg]:size-5',
  confirmSamples: 'border-base-300 [&>div]:border-base-300 space-y-2 rounded-xl border p-5 text-xs [&>div]:grid [&>div]:grid-cols-[1fr_auto_1fr] [&>div]:gap-3 [&>div]:border-t [&>div]:py-2 [&>small]:opacity-55 [&>span]:truncate',
  executionCard: 'border-primary/30 bg-primary/5 space-y-5 rounded-xl border p-7',
  executionHeader: 'flex items-center gap-4 [&_p]:truncate [&_p]:text-xs [&_p]:opacity-60 [&>div]:min-w-0 [&>div]:flex-1',
  executionStats: '[&>span]:bg-base-100 grid grid-cols-3 gap-3 text-xs [&_b]:ml-1 [&>span]:rounded-lg [&>span]:p-3',
  executionHint: 'text-xs opacity-55',
  resultCard: 'space-y-4 rounded-xl border p-5',
  resultSuccess: 'border-success/30 bg-success/5',
  resultWarning: 'border-warning/30 bg-warning/5',
  resultHeader: 'flex items-start gap-3 [&_p]:mt-1 [&_p]:text-xs [&>svg]:size-8',
  resultStats: '[&>span]:bg-base-100 grid grid-cols-2 gap-2 text-xs md:grid-cols-4 [&_b]:ml-1 [&>span]:rounded-lg [&>span]:p-3',
  resultDetails: 'border-base-300 rounded-lg border p-3 text-xs [&>summary]:cursor-pointer [&>summary]:font-semibold',
  resultItem: 'border-base-300 mt-2 grid grid-cols-[auto_1fr] gap-x-2 rounded-lg border p-2 [&>small]:col-span-2 [&>small]:mt-1 [&>small]:opacity-60',
  failureBadge: 'badge badge-error badge-xs',
  successItem: 'border-base-300 grid grid-cols-[1fr_auto_1fr] gap-3 border-t py-2 [&>span]:truncate',
  footer: 'border-base-300 flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4',
  footerHint: 'text-base-content/55 max-w-3xl text-xs',
  actions: 'flex items-center gap-2',
})

function statusClass(status: RenamePreviewStatus): string {
  return {
    ready: styles.ready,
    unchanged: styles.unchanged,
    conflict: styles.conflict,
    invalid: styles.invalid,
  }[status]
}
</script>

<style module>
/* 样式由 Shadow DOM 内注入的 Tailwind/DaisyUI 主题提供。 */
</style>
