export const MAX_CLOUD_DOWNLOAD_LINKS = 100
export const MAX_CLOUD_DOWNLOAD_INPUT_LENGTH = 1024 * 1024

/** 云下载签名参数 */
export interface CloudDownloadSignParams {
  sign: string
  time: string
  uid: string
}

/**
 * 校验并规范化云下载链接
 */
export function normalizeCloudDownloadLink(value: string): string {
  const link = value.trim()
  if (!link) {
    throw new Error('下载链接不能为空')
  }

  if (/^magnet:\?/i.test(link)) {
    const query = link.slice(link.indexOf('?') + 1)
    if (!new URLSearchParams(query).has('xt')) {
      throw new Error('无效的磁力链接格式')
    }
    return link
  }

  if (/^ed2k:\/\//i.test(link)) {
    const isFile = /^ed2k:\/\/\|file\|[^|]+\|\d+\|[a-f0-9]{32}\|(?:[^|]*\|)*\/?$/i
      .test(link)
    const isServer = /^ed2k:\/\/\|(?:server|serverlist)\|.+\|\/?$/i
      .test(link)
    if (!isFile && !isServer) {
      throw new Error('无效的电驴链接格式')
    }
    return link
  }

  if (/\s/.test(link)) {
    throw new Error('无效的 URL 格式')
  }

  try {
    const url = new URL(link)
    if (!['http:', 'https:', 'ftp:'].includes(url.protocol)) {
      throw new Error('不支持的协议类型')
    }
    return link
  }
  catch (error) {
    if (error instanceof Error && error.message === '不支持的协议类型') {
      throw error
    }
    throw new Error('无效的 URL 格式')
  }
}

/**
 * 按行解析云下载输入
 */
export function parseCloudDownloadInput(value: string): {
  urls: string[]
  rejected: string[]
} {
  const urls: string[] = []
  const rejected: string[] = []

  value.split(/\r?\n/).forEach((line) => {
    const link = line.trim()
    if (!link) {
      return
    }
    try {
      urls.push(normalizeCloudDownloadLink(link))
    }
    catch {
      rejected.push(link)
    }
  })

  return { urls, rejected }
}

/**
 * 构建批量云下载请求表单
 */
export function buildCloudDownloadTaskForm(
  urls: string[],
  sign: CloudDownloadSignParams,
  destinationCid?: string,
): URLSearchParams {
  const body = new URLSearchParams()
  body.append('sign', sign.sign)
  body.append('time', sign.time)
  body.append('uid', sign.uid)
  urls.forEach((url, index) => body.append(`url[${index}]`, url))
  body.append('savepath', '')
  if (destinationCid) {
    body.append('wp_path_id', destinationCid)
  }
  return body
}

/**
 * 构建 BT 任务请求表单
 */
export function buildBtTaskForm(options: {
  infoHash: string
  wanted: number[]
  destinationCid: string
  savePath: string
  sha1?: string
}): URLSearchParams {
  const body = new URLSearchParams()
  body.append('info_hash', options.infoHash)
  body.append('wanted', options.wanted.join(','))
  body.append('savepath', options.savePath)
  body.append('wp_path_id', options.destinationCid)
  if (options.sha1) {
    body.append('sha1', options.sha1)
  }
  return body
}
