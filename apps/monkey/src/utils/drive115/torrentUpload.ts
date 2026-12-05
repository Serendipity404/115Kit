import { unsafeWindow } from '$'
import { fetchRequest } from '@/utils/request/fetchRequest'
import { get115UserId } from './userId'

/** 上传初始化响应 */
interface TorrentUploadInitResponse {
  state?: boolean
  host: string
  policy: string
  accessid: string
  callback: string
  signature: string
  object: string
  message?: string
}

/** 上传完成响应 */
export interface TorrentUploadResult {
  state: boolean
  message?: string
  data: {
    sha1: string
    pick_code?: string
    file_id?: string
    file_name?: string
  }
}

/** torrent 上传配置 */
export interface TorrentUploadOptions {
  signal?: AbortSignal
  onProgress?: (percentage: number) => void
}

async function initTorrentUpload(
  file: File,
  targetCid: string,
  signal?: AbortSignal,
): Promise<TorrentUploadInitResponse> {
  const body = new URLSearchParams({
    userid: get115UserId(unsafeWindow ?? window),
    filename: file.name,
    filesize: String(file.size),
    target: `U_1_${targetCid}`,
  })
  const controller = new AbortController()
  let timedOut = false
  const abort = () => controller.abort()
  if (signal?.aborted) {
    controller.abort()
  }
  else {
    signal?.addEventListener('abort', abort, { once: true })
  }
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, 10_000)

  try {
    const response = await fetchRequest.post(
      'https://uplb.115.com/3.0/sampleinitupload.php',
      { body, signal: controller.signal },
    )
    if (!response.ok) {
      throw new Error(`上传初始化失败（HTTP ${response.status}）`)
    }
    const result = await response.json() as TorrentUploadInitResponse
    if (
      result.state === false
      || !result.host
      || !result.policy
      || !result.accessid
      || !result.callback
      || !result.signature
      || !result.object
    ) {
      throw new Error(result.message || '上传初始化失败')
    }
    return result
  }
  catch (error) {
    if (timedOut) {
      throw new Error('上传初始化超时')
    }
    if (signal?.aborted) {
      throw new Error('BT 文件上传已取消')
    }
    throw error
  }
  finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

function uploadToOss(
  init: TorrentUploadInitResponse,
  file: File,
  targetCid: string,
  options: TorrentUploadOptions,
): Promise<TorrentUploadResult> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new Error('BT 文件上传已取消'))
      return
    }
    const xhr = new XMLHttpRequest()
    xhr.timeout = 30_000
    const abort = () => xhr.abort()
    options.signal?.addEventListener('abort', abort, { once: true })

    const cleanup = () => {
      options.signal?.removeEventListener('abort', abort)
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        options.onProgress?.(Math.round(event.loaded / event.total * 100))
      }
    })
    xhr.addEventListener('load', () => {
      cleanup()
      if (xhr.status !== 200) {
        reject(new Error(`BT 文件上传失败（HTTP ${xhr.status}）`))
        return
      }
      try {
        const result = JSON.parse(xhr.responseText) as TorrentUploadResult
        if (!result.state || !result.data?.sha1) {
          reject(new Error(result.message || 'BT 文件上传失败'))
          return
        }
        resolve(result)
      }
      catch {
        reject(new Error('BT 文件上传响应格式错误'))
      }
    })
    xhr.addEventListener('error', () => {
      cleanup()
      reject(new Error('BT 文件上传网络错误'))
    })
    xhr.addEventListener('timeout', () => {
      cleanup()
      reject(new Error('BT 文件上传超时'))
    })
    xhr.addEventListener('abort', () => {
      cleanup()
      reject(new Error('BT 文件上传已取消'))
    })

    const body = new FormData()
    body.append('name', file.name)
    body.append('policy', init.policy)
    body.append('OSSAccessKeyId', init.accessid)
    body.append('success_action_status', '200')
    body.append('callback', init.callback)
    body.append('signature', init.signature)
    body.append('key', init.object)
    body.append('target', `U_1_${targetCid}`)
    body.append('file', file)

    xhr.open('POST', init.host)
    xhr.send(body)
  })
}

/**
 * 上传 torrent 到 115 BT 临时目录
 */
export async function uploadTorrent(
  file: File,
  targetCid: string,
  options: TorrentUploadOptions = {},
): Promise<TorrentUploadResult> {
  if (!file.name.toLowerCase().endsWith('.torrent')) {
    throw new Error('请选择 .torrent 种子文件')
  }
  const init = await initTorrentUpload(file, targetCid, options.signal)
  return uploadToOss(init, file, targetCid, options)
}
