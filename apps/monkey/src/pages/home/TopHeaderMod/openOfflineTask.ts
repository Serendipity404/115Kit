import { openCloudDownloadDialog } from '@/components/CloudDownloadDialog/cloudDownloadDialog'

/**
 * 在新旧页面打开统一的云下载任务弹框。
 * 传入磁力链接时只预填，等待用户确认保存目录后手动提交。
 */
export function openOfflineTask(magnet?: string): void {
  openCloudDownloadDialog({ initialLink: magnet })
}
