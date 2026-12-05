import type { CleanRuleItem, CleanRules, MatchedCleanFile } from './fileTools'
import { GM_addStyle } from '$'
import { appLogger } from '@/utils/logger'
import { showToast } from '@/utils/toast'
import { userSettings } from '@/utils/userSettings'
import { cleanFiles } from './fileTools'
import {
  buildCleanScopeDescription,
  shouldRefreshAfterClean,
} from './fileToolsDialog.utils'
import { refreshFileList } from './refreshButton'
import { getSelectedItems } from './selectedItems'

/** 日志 */
const logger = appLogger.sub('FileToolsDialog')

/** 文件工具对话框配置 */
interface FileToolsDialogOptions {
  /** 页面原生列表刷新后，同步脚本侧数据的回调 */
  onRefresh?: () => Promise<void>
}

/**
 * 文件操作完成后局部刷新列表
 * @description 刷新失败不影响已经完成的文件操作结果。
 */
async function refreshAfterFileOperation(
  options?: FileToolsDialogOptions,
): Promise<void> {
  try {
    const refreshed = await refreshFileList()
    if (!refreshed) {
      showToast('文件操作已完成，但列表自动刷新失败，请点击右下角刷新按钮', 'warning')
      return
    }
    await options?.onRefresh?.()
  }
  catch (error) {
    logger.error('文件操作后的列表刷新失败', error)
    showToast('文件操作已完成，但列表自动刷新失败，请点击右下角刷新按钮', 'warning')
  }
}

/** 模态框根 class */
const DIALOG_ROOT_CLASS = 'master-dialog-root'

/** 默认清理后缀（大小不限） */
const DEFAULT_SUFFIXES: CleanRuleItem[] = [
  'tmp',
  'log',
  'bak',
  'url',
  'html',
  'htm',
  'mht',
  'txt',
].map(value => ({ value }))

/** 默认清理关键词（大小不限） */
const DEFAULT_KEYWORDS: CleanRuleItem[] = [
  '广告',
  '推广',
  '宣传',
  '测试',
].map(value => ({ value }))

/** 规则列表控制器 */
interface RuleListController {
  el: HTMLElement
  countEl: HTMLElement
  getValues: () => CleanRuleItem[]
  setValues: (items: CleanRuleItem[]) => void
  onChange: (listener: () => void) => () => void
}

/**
 * 对话框样式（新旧版通用，模块加载时注入；浅灰中性底 + 立体按钮）
 * 新版 115 页面为 Tailwind v4 应用，其 preflight（button:not(#\#):not(#\#):not(#\#)）
 * 特异性高于脚本样式，关键背景/文字/边框声明需 !important 兜底
 */
GM_addStyle(`
.master-dialog-root {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(31, 41, 55, 0.4);
  backdrop-filter: blur(2px);
  animation: master-fade-in 0.18s ease;
}
/* 弹框入场动画 */
@keyframes master-fade-in {
  from {
    opacity: 0;
  }
}
@keyframes master-dialog-in {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
.master-dialog-box {
  position: relative;
  width: 460px;
  max-width: 92vw;
  max-height: 85vh;
  overflow-y: auto;
  background: linear-gradient(180deg, #fbfcfd 0%, #f2f4f7 100%);
  border-radius: 16px;
  border: 1px solid #e3e6eb;
  box-shadow:
    0 16px 48px rgba(31, 41, 55, 0.18),
    0 4px 12px rgba(31, 41, 55, 0.08);
  animation: master-dialog-in 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.15);
}
/* 顶部渐变强调条 */
.master-dialog-box::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  border-radius: 16px 16px 0 0;
  background: linear-gradient(90deg, #a78bfa, #6366f1 55%, #8b5cf6);
  pointer-events: none;
}
.master-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px 12px;
}
.master-dialog-title {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0.5px;
  background: linear-gradient(90deg, #8b5cf6, #6366f1);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.master-dialog-close {
  border: none;
  background: none;
  font-size: 18px;
  line-height: 1;
  color: #9ca3af;
  cursor: pointer;
  /* Tailwind v4 preflight 重置 button padding，需 !important */
  padding: 2px 6px !important;
  border-radius: 50%;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}
.master-dialog-close:hover {
  color: #6d28d9;
  background: rgba(139, 92, 246, 0.12);
}
.master-dialog-body {
  padding: 8px 18px 18px;
}
.master-dialog-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.master-dialog-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: #7c3aed;
  margin-top: 4px;
}
.master-dialog-label__icon {
  font-size: 14px;
  line-height: 1;
}
/* 包含子目录开关（卡片式） */
.master-dialog-subdir {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  padding: 8px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  cursor: pointer;
  user-select: none;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;
}
.master-dialog-subdir:hover {
  border-color: #c4b5fd;
}
.master-dialog-subdir:has(.master-dialog-subdir__check:checked) {
  border-color: #8b5cf6;
  background: rgba(139, 92, 246, 0.05);
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
}
.master-dialog-subdir__check {
  flex-shrink: 0;
  width: 15px;
  height: 15px;
  accent-color: #8b5cf6;
  cursor: pointer;
  margin: 0;
}
.master-dialog-subdir__text {
  font-size: 12px;
  color: #4b5563;
}
/* 选中范围说明（提示卡） */
.master-dialog-scope {
  margin-top: 4px;
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.6;
  color: #5b21b6;
  background: rgba(139, 92, 246, 0.08);
  border: 1px solid rgba(139, 92, 246, 0.18);
  border-radius: 10px;
  word-break: break-all;
}
.master-dialog-input {
  height: 34px;
  padding: 0 10px !important;
  font-size: 13px;
  color: #1f2937;
  border: 1px solid #d1d5db;
  border-radius: 10px;
  outline: none;
  box-sizing: border-box;
  width: 100%;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
  /* Tailwind v4 preflight 重置 input 背景/padding，需 !important */
  background: #fff !important;
}
.master-dialog-input:focus {
  border-color: #8b5cf6;
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.18);
}
/* 规则列表（后缀/关键词，每行可单独设置大小上限） */
.master-rule-list {
  max-height: 180px;
  overflow-y: auto;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 8px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: #f3f4f6;
}
.master-rule-list:empty {
  display: none;
}
.master-rule-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 2px 6px rgba(31, 41, 55, 0.06);
}
.master-rule-item__name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #1f2937;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.master-rule-item__size {
  width: 64px;
  height: 24px;
  padding: 0 6px !important;
  font-size: 12px;
  color: #1f2937;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  outline: none;
  box-sizing: border-box;
  /* Tailwind v4 preflight 重置 input 背景/padding，需 !important */
  background: #fff !important;
}
.master-rule-item__size:focus {
  border-color: #8b5cf6;
}
.master-rule-item__size-unit {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
}
.master-rule-item__remove {
  border: none;
  background: none;
  padding: 0 2px;
  font-size: 14px;
  line-height: 1;
  color: #9ca3af;
  cursor: pointer;
}
.master-rule-item__remove:hover {
  color: #dc2626;
}
.master-rule-add-row {
  display: flex;
  gap: 6px;
}
.master-rule-add-row .master-dialog-input--value {
  flex: 1;
  min-width: 0;
}
.master-rule-add-row .master-dialog-input--size {
  width: 64px;
  flex-shrink: 0;
}
.master-rule-add-btn {
  height: 34px;
  padding: 0 16px !important;
  font-size: 13px;
  font-weight: 600;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  color: #fff !important;
  background: linear-gradient(180deg, #8b5cf6, #6d28d9) !important;
  border: none !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 4px 12px rgba(109, 40, 217, 0.35);
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease,
    filter 0.15s ease;
}
.master-rule-add-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.06);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 6px 16px rgba(109, 40, 217, 0.45);
}
/* 文件列表（数量徽章头 + 自定义滚动条） */
.master-dialog-filelist {
  max-height: 260px;
  overflow-y: auto;
  margin-top: 4px;
  padding: 6px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #f3f4f6;
  display: none;
}
.master-dialog-filelist--show {
  display: block;
}
.master-dialog-filelist__head {
  position: sticky;
  top: -6px;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: -6px -10px 4px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 700;
  color: #6d28d9;
  background: linear-gradient(180deg, #f3f4f6 70%, rgba(243, 244, 246, 0.85));
  border-bottom: 1px solid #e5e7eb;
  border-radius: 10px 10px 0 0;
}
.master-dialog-filelist__hint {
  font-size: 11px;
  font-weight: 400;
  color: #9ca3af;
  white-space: nowrap;
}
.master-dialog-filelist__item {
  padding: 4px 6px;
  font-size: 12px;
  color: #374151;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  border-radius: 6px;
  cursor: default;
  transition:
    background-color 0.12s ease,
    color 0.12s ease;
}
.master-dialog-filelist__item:hover {
  background: rgba(139, 92, 246, 0.1);
  color: #6d28d9;
}
/* 文件列表 / 规则列表 / 弹框滚动条 */
.master-dialog-filelist::-webkit-scrollbar,
.master-rule-list::-webkit-scrollbar,
.master-dialog-box::-webkit-scrollbar {
  width: 6px;
}
.master-dialog-filelist::-webkit-scrollbar-thumb,
.master-rule-list::-webkit-scrollbar-thumb,
.master-dialog-box::-webkit-scrollbar-thumb {
  background: #d1c4f5;
  border-radius: 3px;
}
.master-dialog-filelist::-webkit-scrollbar-thumb:hover,
.master-rule-list::-webkit-scrollbar-thumb:hover,
.master-dialog-box::-webkit-scrollbar-thumb:hover {
  background: #a78bfa;
}
.master-dialog-filelist::-webkit-scrollbar-track,
.master-rule-list::-webkit-scrollbar-track,
.master-dialog-box::-webkit-scrollbar-track {
  background: transparent;
}
/* 空状态 */
.master-dialog-empty {
  display: none;
  margin-top: 4px;
  padding: 20px 12px 16px;
  border: 1px dashed #d1d5db;
  border-radius: 12px;
  background: rgba(249, 250, 251, 0.8);
  text-align: center;
}
.master-dialog-empty--show {
  display: block;
}
.master-dialog-empty__icon {
  font-size: 26px;
  line-height: 1;
}
.master-dialog-empty__text {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #6b7280;
}
.master-dialog-empty__hint {
  margin-top: 2px;
  font-size: 12px;
  color: #9ca3af;
}
/* 状态行（可带加载 spinner） */
.master-dialog-status {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  min-height: 18px;
  margin-top: 6px;
  font-size: 12px;
  color: #6b7280;
  word-break: break-all;
}
.master-dialog-status__text {
  flex: 1;
  min-width: 0;
}
.master-dialog-status__spinner {
  display: none;
  flex-shrink: 0;
  width: 13px;
  height: 13px;
  margin-top: 2px;
  border: 2px solid rgba(139, 92, 246, 0.25);
  border-top-color: #8b5cf6;
  border-radius: 50%;
  animation: master-spin 0.7s linear infinite;
}
.master-dialog-status--busy .master-dialog-status__spinner {
  display: block;
}
@keyframes master-spin {
  to {
    transform: rotate(360deg);
  }
}
/* 说明文本（\n 换行生效；danger 确认用红卡，info 用浅灰卡） */
.master-dialog-desc {
  margin: 0 0 8px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.7;
  color: #374151;
  white-space: pre-line;
  border-radius: 10px;
  border: 1px solid #eef0f3;
  background: #f9fafb;
}
.master-dialog-desc--warn {
  border-color: #fde2e2;
  background: #fff7f7;
}
.master-dialog-desc--warn b {
  color: #dc2626;
}
.master-dialog-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 12px;
}
/* 立体按钮：渐变 + 顶部内高光 + 柔和阴影，hover 上浮、active 回弹；无实线边框 */
.master-dialog-btn {
  height: 34px;
  padding: 0 18px !important;
  font-size: 13px;
  font-weight: 600;
  border-radius: 999px;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease,
    filter 0.15s ease;
  /* Tailwind v4 preflight 重置 button 背景/padding，需 !important 保证脚本样式生效 */
  color: #374151 !important;
  background: linear-gradient(180deg, #ffffff, #f3f4f6) !important;
  border: none !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 2px 6px rgba(31, 41, 55, 0.08);
}
.master-dialog-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.02);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 5px 14px rgba(31, 41, 55, 0.14);
}
.master-dialog-btn:active {
  transform: translateY(0);
}
.master-dialog-btn--primary {
  color: #fff !important;
  background: linear-gradient(180deg, #8b5cf6, #6d28d9) !important;
  border: none !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 4px 12px rgba(109, 40, 217, 0.35);
}
.master-dialog-btn--primary:hover {
  filter: brightness(1.06);
  background: linear-gradient(180deg, #8b5cf6, #6d28d9) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 6px 16px rgba(109, 40, 217, 0.45);
}
.master-dialog-btn--danger {
  color: #fff !important;
  background: linear-gradient(180deg, #f87171, #dc2626) !important;
  border: none !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 4px 12px rgba(220, 38, 38, 0.35);
}
.master-dialog-btn--danger:hover {
  filter: brightness(1.06);
  background: linear-gradient(180deg, #f87171, #dc2626) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 6px 16px rgba(220, 38, 38, 0.45);
}
.master-dialog-btn:disabled {
  opacity: 0.5 !important;
  cursor: not-allowed !important;
}
.master-dialog-btn:focus-visible,
.master-rule-add-btn:focus-visible,
.master-dialog-close:focus-visible {
  outline: 2px solid #a78bfa;
  outline-offset: 2px;
}
/* 次级操作行（保存规则 / 恢复默认）：左对齐、小号幽灵按钮 */
.master-dialog-actions--secondary {
  justify-content: flex-start;
  margin-top: 2px;
  gap: 6px;
}
.master-dialog-btn--ghost {
  height: 28px;
  padding: 0 12px !important;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280 !important;
  background: rgba(255, 255, 255, 0.6) !important;
  border: none !important;
  box-shadow: none;
}
.master-dialog-btn--ghost:hover {
  color: #6d28d9 !important;
  background: rgba(139, 92, 246, 0.1) !important;
  box-shadow: none;
}

/* 清理文件：宽屏双栏工作区 */
.master-dialog-box--clean {
  display: flex;
  flex-direction: column;
  width: min(920px, 94vw);
  height: min(760px, 90vh);
  max-width: 94vw;
  max-height: 90vh;
  overflow: hidden;
}
.master-dialog-box--clean .master-dialog-header {
  flex-shrink: 0;
  padding: 18px 22px 14px;
  border-bottom: 1px solid #e5e7eb;
  background: rgba(255, 255, 255, 0.72);
}
.master-dialog-box--clean .master-dialog-title {
  font-size: 19px;
}
.master-dialog-box--clean .master-dialog-body {
  display: flex;
  flex: 1;
  min-height: 0;
  padding: 16px 18px 18px;
  overflow: hidden;
}
.master-clean-dialog {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}
.master-clean-workspace {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: 14px;
}
.master-clean-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e2e5ea;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 5px 16px rgba(31, 41, 55, 0.05);
}
.master-clean-panel__header {
  flex-shrink: 0;
  padding: 14px 16px 12px;
  border-bottom: 1px solid #eceef2;
  background: linear-gradient(180deg, #fff, #fafbfc);
}
.master-clean-panel__title {
  margin: 0;
  font-size: 15px;
  font-weight: 750;
  color: #1f2937;
}
.master-clean-panel__subtitle {
  margin: 4px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: #8b93a1;
}
.master-clean-panel__body {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  overflow-y: auto;
}
.master-clean-scope-card,
.master-clean-rule-card {
  flex-shrink: 0;
  padding: 12px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
}
.master-clean-scope-card {
  border-color: rgba(139, 92, 246, 0.2);
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.07), rgba(99, 102, 241, 0.04));
}
.master-clean-scope-card__header,
.master-clean-rule-card__header {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}
.master-clean-scope-card__icon,
.master-clean-rule-card__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: rgba(139, 92, 246, 0.11);
  font-size: 14px;
}
.master-clean-scope-card__title,
.master-clean-rule-card__title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #2f3744;
}
.master-clean-scope-card__detail,
.master-clean-rule-card__desc {
  margin: 3px 0 0;
  font-size: 11px;
  line-height: 1.55;
  color: #7b8492;
  word-break: break-all;
}
.master-clean-rule-card__heading {
  flex: 1;
  min-width: 0;
}
.master-clean-rule-card__count {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 999px;
  color: #6d28d9;
  background: rgba(139, 92, 246, 0.1);
  font-size: 11px;
  font-weight: 600;
}
.master-clean-rule-card > .master-dialog-form {
  gap: 8px;
  margin-top: 10px;
}
.master-clean-rule-card .master-rule-list {
  max-height: 152px;
  padding: 0 4px 0 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.master-clean-rule-card .master-rule-item {
  border: 1px solid #edf0f3;
  box-shadow: none;
}
.master-rule-add-row__size {
  position: relative;
  flex-shrink: 0;
  width: 92px;
}
.master-rule-add-row__size .master-dialog-input--size {
  width: 100%;
  padding-right: 28px !important;
}
.master-rule-add-row__size > span {
  position: absolute;
  top: 50%;
  right: 8px;
  color: #9ca3af;
  font-size: 11px;
  pointer-events: none;
  transform: translateY(-50%);
}
.master-clean-scope-card .master-dialog-subdir {
  margin-top: 10px;
  background: rgba(255, 255, 255, 0.8);
}
.master-dialog-subdir:has(.master-dialog-subdir__check:disabled) {
  border-color: rgba(139, 92, 246, 0.12);
  background: rgba(255, 255, 255, 0.55);
  cursor: default;
  box-shadow: none;
}
.master-dialog-subdir__check:disabled {
  cursor: default;
  opacity: 0.7;
}
.master-clean-preview {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  padding: 12px;
}
.master-clean-preview .master-dialog-status {
  flex-shrink: 0;
  min-height: 32px;
  margin: 0 0 10px;
  padding: 7px 9px;
  border-radius: 9px;
  background: #f4f5f7;
}
.master-dialog-guide {
  display: flex;
  flex: 1;
  min-height: 180px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 28px 22px;
  border: 1px dashed #d8dce3;
  border-radius: 12px;
  background: linear-gradient(180deg, #fbfcfd, #f7f8fa);
  text-align: center;
}
.master-dialog-guide--hidden {
  display: none;
}
.master-dialog-guide--error {
  border-color: #fecaca;
  background: #fff8f8;
}
.master-dialog-guide__icon {
  font-size: 34px;
  line-height: 1;
}
.master-dialog-guide__title {
  margin-top: 12px;
  font-size: 14px;
  font-weight: 700;
  color: #4b5563;
}
.master-dialog-guide__hint {
  max-width: 260px;
  margin-top: 5px;
  font-size: 12px;
  line-height: 1.65;
  color: #8b93a1;
}
.master-clean-preview .master-dialog-filelist {
  flex: 1;
  min-height: 0;
  max-height: none;
  margin-top: 0;
}
.master-clean-preview .master-dialog-empty {
  flex: 1;
  min-height: 180px;
  margin-top: 0;
  padding-top: 58px;
}
.master-clean-footer {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid #e1e4e8;
}
.master-clean-footer__secondary,
.master-clean-footer__primary {
  display: flex;
  align-items: center;
  gap: 8px;
}
.master-clean-footer__secondary .master-dialog-btn--ghost {
  height: 32px;
}

@media (max-width: 760px) {
  .master-dialog-box--clean {
    width: 94vw;
    height: auto;
    max-height: 92vh;
    overflow-y: auto;
  }
  .master-dialog-box--clean .master-dialog-body {
    display: block;
    overflow: visible;
  }
  .master-clean-dialog {
    display: block;
  }
  .master-clean-workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .master-clean-panel {
    min-height: 360px;
    overflow: visible;
  }
  .master-clean-panel__body,
  .master-clean-preview {
    overflow: visible;
  }
  .master-clean-footer {
    position: sticky;
    bottom: -18px;
    z-index: 3;
    flex-wrap: wrap;
    margin: 14px -18px -18px;
    padding: 12px 18px;
    background: rgba(248, 249, 251, 0.97);
    box-shadow: 0 -6px 18px rgba(31, 41, 55, 0.08);
  }
  .master-clean-footer__secondary,
  .master-clean-footer__primary {
    flex-wrap: wrap;
  }
}
`)

/** 模态框关闭回调（统一清理键盘事件并恢复焦点） */
const modalCloseCallbacks = new WeakMap<HTMLElement, () => void>()
let modalId = 0

function closeModal(overlay: HTMLElement): void {
  const close = modalCloseCallbacks.get(overlay)
  if (close) {
    close()
  }
  else {
    overlay.remove()
  }
}

/**
 * 创建模态框容器
 * @param title 标题
 * @param content 内容
 * @param onClose 关闭回调（×、点击遮罩关闭时触发；确认回调内由调用方自行触发）
 * @param boxModifier 弹框容器修饰 class
 * @param replaceExisting 是否替换已打开的工具弹框
 */
function createModal(
  title: string,
  content: HTMLElement,
  onClose?: () => void,
  boxModifier?: string,
  replaceExisting = true,
): HTMLElement {
  if (replaceExisting) {
    document
      .querySelectorAll<HTMLElement>(`.${DIALOG_ROOT_CLASS}`)
      .forEach(closeModal)
  }
  const previouslyFocused = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null

  const overlay = document.createElement('div')
  overlay.className = DIALOG_ROOT_CLASS

  const box = document.createElement('div')
  box.className = `master-dialog-box${boxModifier ? ` ${boxModifier}` : ''}`
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-modal', 'true')
  box.tabIndex = -1

  const header = document.createElement('div')
  header.className = 'master-dialog-header'
  const titleEl = document.createElement('span')
  titleEl.className = 'master-dialog-title'
  titleEl.id = `master-dialog-title-${modalId += 1}`
  titleEl.textContent = title
  box.setAttribute('aria-labelledby', titleEl.id)
  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'master-dialog-close'
  closeBtn.textContent = '×'
  closeBtn.setAttribute('aria-label', '关闭弹框')
  header.append(titleEl, closeBtn)

  const body = document.createElement('div')
  body.className = 'master-dialog-body'
  body.append(content)

  box.append(header, body)
  overlay.append(box)

  let closed = false
  const isTopmost = () => {
    const overlays = document.querySelectorAll(`.${DIALOG_ROOT_CLASS}`)
    return overlays[overlays.length - 1] === overlay
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isTopmost()) {
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      closeModal(overlay)
      return
    }
    if (event.key !== 'Tab') {
      return
    }
    const focusable = Array.from(
      box.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter(el => el.offsetParent !== null)
    if (!focusable.length) {
      event.preventDefault()
      box.focus()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    }
    else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  const close = () => {
    if (closed) {
      return
    }
    closed = true
    document.removeEventListener('keydown', onKeyDown)
    modalCloseCallbacks.delete(overlay)
    onClose?.()
    overlay.remove()
    if (previouslyFocused?.isConnected) {
      previouslyFocused.focus()
    }
  }
  modalCloseCallbacks.set(overlay, close)
  closeBtn.addEventListener('click', close)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close()
    }
  })
  document.addEventListener('keydown', onKeyDown)
  document.body.append(overlay)
  queueMicrotask(() => {
    if (overlay.isConnected) {
      closeBtn.focus()
    }
  })
  return overlay
}

/**
 * 打开模态框二次确认
 * @param title 标题
 * @param message 提示内容
 * @param confirmText 确认按钮文字
 * @param onConfirm 确认回调
 */
export function openConfirmDialog(
  title: string,
  message: string,
  confirmText: string,
  onConfirm: () => void,
): void {
  const content = document.createElement('div')
  content.className = 'master-dialog-form'

  const desc = document.createElement('p')
  desc.className = 'master-dialog-desc master-dialog-desc--warn'
  desc.textContent = message

  const buttons = document.createElement('div')
  buttons.className = 'master-dialog-actions'
  const confirmBtn = document.createElement('button')
  confirmBtn.type = 'button'
  confirmBtn.className = 'master-dialog-btn master-dialog-btn--danger'
  confirmBtn.textContent = confirmText
  const cancelBtn = document.createElement('button')
  cancelBtn.type = 'button'
  cancelBtn.className = 'master-dialog-btn'
  cancelBtn.textContent = '取消'
  buttons.append(cancelBtn, confirmBtn)

  content.append(desc, buttons)
  /** 保留底层工作区，取消二次确认后可继续调整规则 */
  const overlay = createModal(title, content, undefined, undefined, false)

  confirmBtn.addEventListener('click', () => {
    closeModal(overlay)
    onConfirm()
  })
  cancelBtn.addEventListener('click', () => closeModal(overlay))
}

/**
 * 创建规则列表（后缀/关键词，支持添加、删除，每行可单独设置大小上限 MB）
 * @param initial 初始规则项
 * @param valuePlaceholder 值输入框占位
 * @param sizePlaceholder 大小输入框占位
 * @returns 列表元素与读取函数
 */
function createRuleList(
  initial: CleanRuleItem[],
  valuePlaceholder: string,
  sizePlaceholder: string,
  withSize = true,
): RuleListController {
  const values: CleanRuleItem[] = initial.map(item => ({
    value: item.value,
    maxSizeMB: item.maxSizeMB,
  }))
  const listeners = new Set<() => void>()

  const container = document.createElement('div')
  container.className = 'master-rule-list'
  const countEl = document.createElement('span')
  countEl.className = 'master-clean-rule-card__count'

  const notifyChange = () => listeners.forEach(listener => listener())
  const render = () => {
    container.innerHTML = ''
    countEl.textContent = `${values.length} 条`
    values.forEach((item, index) => {
      const row = document.createElement('div')
      row.className = 'master-rule-item'

      const name = document.createElement('span')
      name.className = 'master-rule-item__name'
      name.textContent = item.value
      name.title = item.value

      const sizeInput = createInput('number', sizePlaceholder)
      sizeInput.className = 'master-rule-item__size'
      sizeInput.min = '1'
      sizeInput.step = 'any'
      if (item.maxSizeMB != null && item.maxSizeMB > 0) {
        sizeInput.value = String(item.maxSizeMB)
      }
      sizeInput.title = '大小上限（MB），留空则不限'
      sizeInput.addEventListener('input', () => {
        const num = Number(sizeInput.value)
        item.maxSizeMB = sizeInput.value
          ? (Number.isNaN(num) || num <= 0 ? undefined : num)
          : undefined
        notifyChange()
      })
      sizeInput.addEventListener('change', () => {
        const num = Number(sizeInput.value)
        if (sizeInput.value && (Number.isNaN(num) || num <= 0)) {
          sizeInput.value = ''
          item.maxSizeMB = undefined
          notifyChange()
          showToast('大小上限必须大于 0 MB')
        }
      })

      const unit = document.createElement('span')
      unit.className = 'master-rule-item__size-unit'
      unit.textContent = 'MB'

      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'master-rule-item__remove'
      remove.textContent = '×'
      remove.title = `删除规则 ${item.value}`
      remove.setAttribute('aria-label', `删除规则 ${item.value}`)
      remove.addEventListener('click', () => {
        values.splice(index, 1)
        render()
        notifyChange()
      })

      row.append(name)
      if (withSize) {
        row.append(sizeInput, unit)
      }
      row.append(remove)
      container.append(row)
    })
  }
  render()

  const addRow = document.createElement('div')
  addRow.className = 'master-rule-add-row'
  const valueInput = createInput('text', valuePlaceholder)
  valueInput.className = 'master-dialog-input master-dialog-input--value'
  const sizeWrap = document.createElement('div')
  sizeWrap.className = 'master-rule-add-row__size'
  const sizeInput = createInput('number', sizePlaceholder)
  sizeInput.className = 'master-dialog-input master-dialog-input--size'
  sizeInput.min = '1'
  sizeInput.step = 'any'
  sizeInput.title = '大小上限（MB），留空则不限'
  const sizeUnit = document.createElement('span')
  sizeUnit.textContent = 'MB'
  sizeWrap.append(sizeInput, sizeUnit)
  valueInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addValue()
    }
  })
  const addBtn = document.createElement('button')
  addBtn.type = 'button'
  addBtn.className = 'master-rule-add-btn'
  addBtn.textContent = '添加'
  addBtn.addEventListener('click', addValue)
  addRow.append(valueInput)
  if (withSize) {
    addRow.append(sizeWrap)
  }
  addRow.append(addBtn)

  function addValue() {
    const value = valueInput.value.trim()
    if (!value) {
      valueInput.focus()
      return
    }
    if (!values.some(v => v.value.toLowerCase() === value.toLowerCase())) {
      const num = Number(sizeInput.value)
      if (sizeInput.value && (Number.isNaN(num) || num <= 0)) {
        showToast('大小上限必须大于 0 MB')
        sizeInput.focus()
        return
      }
      values.push({
        value,
        maxSizeMB: sizeInput.value
          ? (Number.isNaN(num) || num <= 0 ? undefined : num)
          : undefined,
      })
      render()
      notifyChange()
    }
    valueInput.value = ''
    sizeInput.value = ''
    valueInput.focus()
  }

  const el = document.createElement('div')
  el.className = 'master-dialog-form'
  el.append(container, addRow)

  return {
    el,
    countEl,
    getValues: () => values.map(item => ({ ...item })),
    /** 整体替换规则项（用于恢复默认） */
    setValues: (items: CleanRuleItem[]) => {
      values.splice(0, values.length, ...items.map(item => ({
        value: item.value,
        maxSizeMB: item.maxSizeMB,
      })))
      render()
      notifyChange()
    },
    onChange: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/**
 * 创建清理规则分组卡片
 */
function createRuleCard(
  title: string,
  description: string,
  icon: string,
  controller: RuleListController,
): HTMLElement {
  const card = document.createElement('section')
  card.className = 'master-clean-rule-card'

  const header = document.createElement('div')
  header.className = 'master-clean-rule-card__header'
  const iconEl = document.createElement('span')
  iconEl.className = 'master-clean-rule-card__icon'
  iconEl.textContent = icon
  const heading = document.createElement('div')
  heading.className = 'master-clean-rule-card__heading'
  const titleEl = document.createElement('h3')
  titleEl.className = 'master-clean-rule-card__title'
  titleEl.textContent = title
  const descEl = document.createElement('p')
  descEl.className = 'master-clean-rule-card__desc'
  descEl.textContent = description
  heading.append(titleEl, descEl)
  header.append(iconEl, heading, controller.countEl)

  card.append(header, controller.el)
  return card
}

/**
 * 打开清理文件对话框
 * @param cid 当前目录 id
 * @param options 列表刷新配置
 */
export function openCleanDialog(
  cid: string,
  options?: FileToolsDialogOptions,
): void {
  const content = document.createElement('div')
  content.className = 'master-clean-dialog'

  /** 状态行（spinner + 文本） */
  const statusBar = createStatusBar()
  const setStatus = statusBar.setText
  const setBusy = statusBar.setBusy

  /** 文件列表（查询结果） */
  const fileList = document.createElement('div')
  fileList.className = 'master-dialog-filelist'

  /** 初始引导 / 错误提示 */
  const guideBox = document.createElement('div')
  guideBox.className = 'master-dialog-guide'
  const guideIcon = document.createElement('div')
  guideIcon.className = 'master-dialog-guide__icon'
  const guideTitle = document.createElement('div')
  guideTitle.className = 'master-dialog-guide__title'
  const guideHint = document.createElement('div')
  guideHint.className = 'master-dialog-guide__hint'
  guideBox.append(guideIcon, guideTitle, guideHint)
  const setGuide = (
    icon: string,
    title: string,
    hint: string,
    error = false,
  ) => {
    guideIcon.textContent = icon
    guideTitle.textContent = title
    guideHint.textContent = hint
    guideBox.classList.toggle('master-dialog-guide--error', error)
    guideBox.classList.remove('master-dialog-guide--hidden')
  }
  setGuide('🔎', '先查询，再清理', '配置左侧规则后，点击“查询匹配”预览将被处理的文件和文件夹')

  /** 空状态（无匹配文件时展示） */
  const emptyBox = document.createElement('div')
  emptyBox.className = 'master-dialog-empty'
  emptyBox.innerHTML = `
    <div class="master-dialog-empty__icon">🎉</div>
    <div class="master-dialog-empty__text">没有匹配的项目</div>
    <div class="master-dialog-empty__hint">当前范围很干净，也可以调整规则后重新查询</div>
  `

  /** 选中项（勾选模式；未勾选则为空） */
  const selectedItems = getSelectedItems()
  const selectedFiles = selectedItems.filter(item => !item.isFolder)
  const selectedDirs = selectedItems.filter(item => item.isFolder)
  const hasSelection = selectedItems.length > 0
  const scopeDescription = buildCleanScopeDescription(selectedItems)

  /** 后缀规则列表（优先读取已保存的自定义规则，未保存用内置默认） */
  const savedRules = userSettings.value.cleanRules
  const initialSuffixes = savedRules?.suffixes?.length
    ? savedRules.suffixes
    : DEFAULT_SUFFIXES
  const initialKeywords = savedRules?.keywords?.length
    ? savedRules.keywords
    : DEFAULT_KEYWORDS
  const suffixList = createRuleList(initialSuffixes, '添加后缀，如 mp4', '不限')
  const keywordList = createRuleList(initialKeywords, '添加关键词，如 广告', '不限')
  const suffixCard = createRuleCard(
    '文件后缀',
    '匹配任一后缀；大小留空表示不限',
    '📄',
    suffixList,
  )
  const keywordCard = createRuleCard(
    '文件名关键词',
    '文件名包含任一关键词即匹配',
    '🔍',
    keywordList,
  )

  const folderList = createRuleList(
    (savedRules?.folderKeywords ?? []).map(value => ({ value })),
    '添加文件夹关键词，如 广告',
    '',
    false,
  )
  const folderCard = createRuleCard(
    '文件夹名称关键词',
    '名称包含任一关键词时，整个文件夹及全部内容移入回收站；不限制大小',
    '📁',
    folderList,
  )

  /** 清理范围卡片 */
  const scopeCard = document.createElement('section')
  scopeCard.className = 'master-clean-scope-card'
  const scopeHeader = document.createElement('div')
  scopeHeader.className = 'master-clean-scope-card__header'
  const scopeIcon = document.createElement('span')
  scopeIcon.className = 'master-clean-scope-card__icon'
  scopeIcon.textContent = hasSelection ? '✓' : '📁'
  const scopeHeading = document.createElement('div')
  const scopeTitle = document.createElement('div')
  scopeTitle.className = 'master-clean-scope-card__title'
  scopeTitle.textContent = scopeDescription.title
  const scopeDetail = document.createElement('div')
  scopeDetail.className = 'master-clean-scope-card__detail'
  scopeDetail.textContent = scopeDescription.detail
  scopeHeading.append(scopeTitle, scopeDetail)
  scopeHeader.append(scopeIcon, scopeHeading)

  /** 包含子目录开关；选中模式下范围已固定，不允许产生误解 */
  const subdirRow = document.createElement('label')
  subdirRow.className = 'master-dialog-subdir'
  const subdirCheck = document.createElement('input')
  subdirCheck.type = 'checkbox'
  subdirCheck.className = 'master-dialog-subdir__check'
  subdirCheck.checked = !hasSelection || selectedDirs.length > 0
  subdirCheck.disabled = hasSelection
  const subdirText = document.createElement('span')
  subdirText.className = 'master-dialog-subdir__text'
  subdirText.textContent = hasSelection
    ? (selectedDirs.length
        ? '选中的目录自身也参与匹配；未命中时递归全部层级'
        : '当前只处理选中的文件，无需扫描子目录')
    : '包含子目录（递归匹配任意层级子目录中的文件和文件夹）'
  subdirRow.append(subdirCheck, subdirText)
  scopeCard.append(scopeHeader, subdirRow)

  /** 持久化当前规则到用户设置 */
  const persistRules = () => {
    userSettings.value.cleanRules = {
      suffixes: suffixList.getValues(),
      keywords: keywordList.getValues(),
      folderKeywords: folderList.getValues().map(item => item.value),
    }
  }

  /** 底部固定操作栏 */
  const footer = document.createElement('div')
  footer.className = 'master-clean-footer'
  const secondaryActions = document.createElement('div')
  secondaryActions.className = 'master-clean-footer__secondary'
  const buttons = document.createElement('div')
  buttons.className = 'master-clean-footer__primary'

  const saveBtn = document.createElement('button')
  saveBtn.type = 'button'
  saveBtn.className = 'master-dialog-btn master-dialog-btn--ghost'
  saveBtn.textContent = '保存规则'
  saveBtn.title = '将当前后缀/关键词规则保存，下次打开仍生效'
  const resetBtn = document.createElement('button')
  resetBtn.type = 'button'
  resetBtn.className = 'master-dialog-btn master-dialog-btn--ghost'
  resetBtn.textContent = '恢复默认'
  resetBtn.title = '恢复内置默认规则'
  secondaryActions.append(resetBtn, saveBtn)

  const cancelBtn = document.createElement('button')
  cancelBtn.type = 'button'
  cancelBtn.className = 'master-dialog-btn'
  cancelBtn.textContent = '取消'
  const queryBtn = document.createElement('button')
  queryBtn.type = 'button'
  queryBtn.className = 'master-dialog-btn master-dialog-btn--primary'
  queryBtn.textContent = '查询匹配'
  const cleanBtn = document.createElement('button')
  cleanBtn.type = 'button'
  cleanBtn.className = 'master-dialog-btn master-dialog-btn--danger'
  cleanBtn.textContent = '确认清理'
  buttons.append(cancelBtn, queryBtn)
  footer.append(secondaryActions, buttons)

  /** 左侧规则区 */
  const rulesPanel = document.createElement('section')
  rulesPanel.className = 'master-clean-panel master-clean-panel--rules'
  const rulesHeader = document.createElement('div')
  rulesHeader.className = 'master-clean-panel__header'
  rulesHeader.innerHTML = `
    <div>
      <h2 class="master-clean-panel__title">清理规则</h2>
      <p class="master-clean-panel__subtitle">规则之间为“或”关系，任意命中即可匹配</p>
    </div>
  `
  const rulesBody = document.createElement('div')
  rulesBody.className = 'master-clean-panel__body'
  rulesBody.append(scopeCard, suffixCard, keywordCard, folderCard)
  rulesPanel.append(rulesHeader, rulesBody)

  /** 右侧匹配预览区 */
  const previewPanel = document.createElement('section')
  previewPanel.className = 'master-clean-panel master-clean-panel--preview'
  const previewHeader = document.createElement('div')
  previewHeader.className = 'master-clean-panel__header'
  previewHeader.innerHTML = `
    <div>
      <h2 class="master-clean-panel__title">匹配预览</h2>
      <p class="master-clean-panel__subtitle">查询不会删除文件，确认前可安全检查结果</p>
    </div>
  `
  const previewBody = document.createElement('div')
  previewBody.className = 'master-clean-preview'
  previewBody.append(statusBar.el, guideBox, fileList, emptyBox)
  previewPanel.append(previewHeader, previewBody)

  const workspace = document.createElement('div')
  workspace.className = 'master-clean-workspace'
  workspace.append(rulesPanel, previewPanel)
  content.append(workspace, footer)

  const overlay = createModal(
    '✨ 智能清理文件',
    content,
    persistRules,
    'master-dialog-box--clean',
  )

  /** 初始提示 */
  setStatus('等待查询')

  const readRules = (): CleanRules => ({
    suffixes: suffixList.getValues(),
    keywords: keywordList.getValues(),
    folderKeywords: folderList.getValues().map(item => item.value),
  })

  const hasAnyRule = (rules: CleanRules) =>
    Boolean(rules.suffixes?.length || rules.keywords?.length || rules.folderKeywords?.length)

  /** 有匹配文件时在底部操作栏末尾显示「确认清理」 */
  const showCleanBtn = (show: boolean) => {
    if (show) {
      if (!cleanBtn.isConnected) {
        buttons.append(cleanBtn)
      }
    }
    else if (cleanBtn.isConnected) {
      cleanBtn.remove()
    }
  }

  /** 渲染文件列表（数量徽章 + 悬停查看完整名称） */
  const renderFileList = (matches: MatchedCleanFile[]) => {
    const names = matches.map(item => item.isFolder ? `📁 ${item.displayName}（含全部内容）` : `📄 ${item.displayName}`)
    const folders = matches.filter(item => item.isFolder).length
    fileList.innerHTML = ''
    if (!names.length) {
      fileList.classList.remove('master-dialog-filelist--show')
      return
    }
    const head = document.createElement('div')
    head.className = 'master-dialog-filelist__head'
    const headText = document.createElement('span')
    headText.textContent = `匹配 ${names.length - folders} 个文件、${folders} 个文件夹`
    const headHint = document.createElement('span')
    headHint.className = 'master-dialog-filelist__hint'
    headHint.textContent = '💡 悬停查看完整名称'
    head.append(headText, headHint)
    fileList.append(head)

    const SHOW_LIMIT = 50
    names.slice(0, SHOW_LIMIT).forEach((name) => {
      const item = document.createElement('div')
      item.className = 'master-dialog-filelist__item'
      item.textContent = name
      // 长文件名悬停显示完整名称（含子目录相对路径）
      item.title = name
      fileList.append(item)
    })
    if (names.length > SHOW_LIMIT) {
      const more = document.createElement('div')
      more.className = 'master-dialog-filelist__item'
      more.textContent = `…等 ${names.length} 个项目`
      more.title = `共 ${names.length} 个项目，仅显示前 ${SHOW_LIMIT} 个`
      fileList.append(more)
    }
    fileList.classList.add('master-dialog-filelist--show')
  }

  /** 规则或范围变化后，旧查询结果立即失效 */
  let previewRevision = 0
  let previewMatches: MatchedCleanFile[] = []
  const invalidatePreview = () => {
    previewRevision += 1
    previewMatches = []
    renderFileList([])
    emptyBox.classList.remove('master-dialog-empty--show')
    showCleanBtn(false)
    setGuide('✏️', '规则已修改', '请重新查询，确认最新规则会匹配哪些项目')
    setStatus('等待重新查询')
  }
  suffixList.onChange(invalidatePreview)
  keywordList.onChange(invalidatePreview)
  folderList.onChange(invalidatePreview)
  subdirCheck.addEventListener('change', invalidatePreview)

  saveBtn.addEventListener('click', () => {
    persistRules()
    showToast('清理规则已保存', 'success')
  })
  resetBtn.addEventListener('click', () => {
    suffixList.setValues(DEFAULT_SUFFIXES)
    keywordList.setValues(DEFAULT_KEYWORDS)
    folderList.setValues([])
    persistRules()
    showToast('已恢复默认规则')
  })

  queryBtn.addEventListener('click', async () => {
    const rules = readRules()
    if (!hasAnyRule(rules)) {
      setGuide('⚠️', '还没有清理规则', '请至少添加一个文件后缀、文件关键词或文件夹关键词', true)
      setStatus('无法查询')
      showToast('请至少填写一个清理条件')
      return
    }
    const queryRevision = previewRevision
    previewMatches = []
    queryBtn.disabled = true
    showCleanBtn(false)
    renderFileList([])
    emptyBox.classList.remove('master-dialog-empty--show')
    guideBox.classList.add('master-dialog-guide--hidden')
    setStatus('正在查询匹配项目…')
    setBusy(true)
    try {
      const result = await cleanFiles(
        cid,
        rules,
        msg => setStatus(msg),
        true,
        subdirCheck.checked,
        hasSelection
          ? {
              selectedFiles: selectedFiles.map(item => item.id),
              selectedDirs,
            }
          : undefined,
      )
      if (queryRevision !== previewRevision) {
        setGuide('✏️', '规则已修改', '本次查询结果已忽略，请使用最新规则重新查询')
        setStatus('等待重新查询')
        return
      }
      if (result.matched) {
        previewMatches = result.matchedFiles
        setStatus(`匹配到 ${result.matched} 项（仅查询，尚未删除）`)
        guideBox.classList.add('master-dialog-guide--hidden')
        renderFileList(result.matchedFiles)
        emptyBox.classList.remove('master-dialog-empty--show')
        cleanBtn.textContent = `确认清理（${result.matched} 个）`
        showCleanBtn(true)
      }
      else {
        previewMatches = []
        setStatus('查询完成，没有匹配项目')
        guideBox.classList.add('master-dialog-guide--hidden')
        fileList.classList.remove('master-dialog-filelist--show')
        emptyBox.classList.add('master-dialog-empty--show')
        showCleanBtn(false)
      }
    }
    catch (error) {
      logger.error('查询失败', error)
      renderFileList([])
      emptyBox.classList.remove('master-dialog-empty--show')
      setGuide('⚠️', '查询失败', '请检查网络后重试，当前没有执行任何删除操作', true)
      setStatus('查询失败，请稍后重试')
      showCleanBtn(false)
    }
    finally {
      queryBtn.disabled = false
      setBusy(false)
    }
  })

  cleanBtn.addEventListener('click', () => {
    const rules = readRules()
    if (!hasAnyRule(rules)) {
      showToast('请至少填写一个清理条件')
      return
    }
    if (!previewMatches.length) {
      showToast('请先查询并确认匹配结果')
      showCleanBtn(false)
      return
    }
    const describeItems = (items: CleanRuleItem[] | undefined) =>
      (items ?? [])
        .map((item) => {
          const sizeText = item.maxSizeMB != null && item.maxSizeMB > 0
            ? `(≤${item.maxSizeMB}MB)`
            : ''
          return `${item.value}${sizeText}`
        })
        .join('、')
    const countText = [
      rules.suffixes?.length ? `后缀：${describeItems(rules.suffixes)}` : '',
      rules.keywords?.length ? `关键词：${describeItems(rules.keywords)}` : '',
      rules.folderKeywords?.length ? `文件夹关键词：${rules.folderKeywords.join('、')}` : '',
    ].filter(Boolean).join('；')
    const scopeText = hasSelection
      ? '将删除选中项（选中的文件、目录及其内部项目）中匹配以下条件的项目'
      : (subdirCheck.checked
          ? '将删除当前目录及其所有子目录中匹配以下条件的项目'
          : '将删除当前目录中匹配以下条件的项目')
    openConfirmDialog(
      '⚠️ 确认清理',
      `${scopeText}：\n${countText}\n\n文件夹将连同全部内容移入回收站，包括未匹配规则的内容及查询后新增的内容。请确认预览目标后再操作。`,
      '确认清理',
      async () => {
        cleanBtn.disabled = true
        setBusy(true)
        try {
          const result = await cleanFiles(
            cid,
            rules,
            msg => setStatus(msg),
            false,
            subdirCheck.checked,
            { confirmedMatches: previewMatches },
          )
          showToast(
            `清理完成：匹配 ${result.matched} 个，删除 ${result.deleted} 个`,
            'success',
          )
          if (shouldRefreshAfterClean(result.deleted)) {
            await refreshAfterFileOperation(options)
          }
          persistRules()
          closeModal(overlay)
        }
        catch (error) {
          logger.error('清理失败', error)
          setStatus(`清理失败：${error instanceof Error ? error.message : String(error)}`)
        }
        finally {
          cleanBtn.disabled = false
          setBusy(false)
        }
      },
    )
  })

  cancelBtn.addEventListener('click', () => {
    persistRules()
    closeModal(overlay)
  })
}

/**
 * 创建表单输入框
 */
function createInput(type: string, placeholder: string): HTMLInputElement {
  const input = document.createElement('input')
  input.type = type
  input.placeholder = placeholder
  input.className = 'master-dialog-input'
  return input
}

/**
 * 创建状态行（spinner + 文本）
 */
function createStatusBar(): {
  el: HTMLElement
  setText: (text: string) => void
  setBusy: (busy: boolean) => void
} {
  const el = document.createElement('div')
  el.className = 'master-dialog-status'
  el.setAttribute('role', 'status')
  el.setAttribute('aria-live', 'polite')
  const spinner = document.createElement('span')
  spinner.className = 'master-dialog-status__spinner'
  const text = document.createElement('span')
  text.className = 'master-dialog-status__text'
  el.append(spinner, text)
  return {
    el,
    setText: (value: string) => {
      text.textContent = value
    },
    setBusy: (busy: boolean) => {
      el.classList.toggle('master-dialog-status--busy', busy)
    },
  }
}
