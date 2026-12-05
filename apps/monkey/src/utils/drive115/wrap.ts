import type { WebApi } from './api'
import type { DownloadResult } from './core'
import { appLogger } from '@/utils/logger'
import { Drive115Core } from './core'

/** 115驱动的包装 */
export class Drive115Wrap extends Drive115Core {
  /** 日志 */
  protected logger = appLogger.sub('Drive115Wrap')
  /** 单批最大处理数量 */
  private BATCH_SIZE = 1150

  /** 获取文件列表 */
  async getFiles(params: WebApi.Req.GetFiles) {
    try {
      const response = await this.webApiGetFiles(params)
      if (response.state) {
        return response
      }
      throw new Error('webapiFiles 获取播放列表失败')
    }
    catch {
      const response = await this.ApsGetNatsortFiles(params)
      if (response.state) {
        return response
      }
      throw new Error(`获取播放列表失败: ${JSON.stringify(response)}`)
    }
  }

  /** 获取播放列表 */
  async getPlaylist(cid: string, offset = 0) {
    const params: WebApi.Req.GetFiles = {
      aid: 1,
      cid,
      offset,
      limit: 1150,
      show_dir: 0,
      nf: '',
      qid: 0,
      type: 4,
      source: '',
      format: 'json',
      star: '',
      is_q: '',
      is_share: '',
      r_all: 1,
      o: 'file_name',
      asc: 1,
      cur: 1,
      natsort: 1,
    }

    return this.getFiles(params)
  }

  /** 获取 m3u8 列表 */
  async getM3u8(pickcode: string) {
    const url = this.getM3u8Url(pickcode)
    const m3u8List = await this.getM3u8Info(url, pickcode)
    return m3u8List
  }

  /** 获取下载地址 */
  async getFileDownloadUrl(pickcode: string): Promise<DownloadResult> {
    try {
      return await this.ProPostAppChromeDownurl(pickcode)
    }
    catch (error) {
      this.logger.warn('第一种获取下载链接失败', error)
      const res = await this.webApiFilesDownload(pickcode)
      return res
    }
  }

  /**
   * 移动文件到目录
   * @param pid 目标目录 id
   * @param fids 文件 id 列表
   * @returns 是否成功
   */
  async moveFiles(pid: string, fids: string[]): Promise<boolean> {
    const batches: string[][] = []
    for (let i = 0; i < fids.length; i += this.BATCH_SIZE) {
      batches.push(fids.slice(i, i + this.BATCH_SIZE))
    }
    let ok = true
    for (const batch of batches) {
      const data: Record<string, string> = { pid }
      batch.forEach((fid, index) => {
        data[`fid[${index}]`] = fid
      })
      try {
        const res = await this.webApiPostFilesMove(data)
        if (!res.state) {
          ok = false
        }
      }
      catch (error) {
        this.logger.error('移动文件失败', error)
        ok = false
      }
    }
    return ok
  }

  /** 使用官方批量接口重命名文件或目录 */
  async renameFiles(
    names: Record<string, string>,
  ): Promise<WebApi.Res.FilesBatchRename> {
    const data: Record<string, string> = { format: 'json' }
    for (const [id, name] of Object.entries(names)) {
      data[`files_new_name[${id}]`] = name
    }
    return this.webApiPostFilesBatchRename(data)
  }

  /**
   * 删除文件/目录（进回收站）
   * @param pid 父目录 id
   * @param fids 文件/目录 id 列表
   * @returns 是否成功
   */
  async deleteFiles(pid: string, fids: string[]): Promise<boolean> {
    const batches: string[][] = []
    for (let i = 0; i < fids.length; i += this.BATCH_SIZE) {
      batches.push(fids.slice(i, i + this.BATCH_SIZE))
    }
    let ok = true
    for (const batch of batches) {
      const data: Record<string, string> = { pid, ignore_warn: '1' }
      batch.forEach((fid, index) => {
        data[`fid[${index}]`] = fid
      })
      try {
        const res = await this.webApiPostRbDelete(data)
        if (!res.state) {
          ok = false
        }
      }
      catch (error) {
        this.logger.error('删除失败', error)
        ok = false
      }
    }
    return ok
  }
}
