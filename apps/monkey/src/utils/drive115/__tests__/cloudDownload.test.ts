import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCloudDownloadDirectory } from '../cloudDownload'

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('$', () => ({ unsafeWindow: undefined }))
vi.mock('@/utils/request/fetchRequest', () => ({
  fetchRequest: {
    get: getMock,
    post: postMock,
  },
}))

function jsonResponse(value: object): Response {
  return new Response(JSON.stringify(value), {
    headers: { 'Content-Type': 'application/json' },
  })
}

function pendingUntilAborted(signal: AbortSignal): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => {
      reject(new DOMException('Aborted', 'AbortError'))
    }, { once: true })
  })
}

describe('新建云下载目录 API', () => {
  beforeEach(() => {
    getMock.mockReset()
    postMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('使用父目录和规范化名称创建并返回目录信息', async () => {
    postMock.mockResolvedValue(jsonResponse({
      state: true,
      cid: 123,
      file_name: '新目录',
    }))

    await expect(createCloudDownloadDirectory('88', '新目录')).resolves.toEqual({
      cid: '123',
      name: '新目录',
    })

    expect(postMock).toHaveBeenCalledOnce()
    const [url, options] = postMock.mock.calls[0]!
    expect(url).toBe('https://webapi.115.com/files/add')
    expect(options.body).toBeInstanceOf(URLSearchParams)
    expect(options.body.toString()).toBe('pid=88&cname=%E6%96%B0%E7%9B%AE%E5%BD%95')
    expect(options.signal).toBeInstanceOf(AbortSignal)
  })

  it('服务端失败时优先显示返回的错误', async () => {
    postMock.mockResolvedValue(jsonResponse({
      state: false,
      error: '目录名称已存在',
    }))

    await expect(
      createCloudDownloadDirectory('0', '重复目录'),
    ).rejects.toThrow('目录名称已存在')
  })

  it('成功响应缺少目录 ID 时拒绝继续进入', async () => {
    postMock.mockResolvedValue(jsonResponse({
      state: true,
      file_name: '新目录',
    }))

    await expect(
      createCloudDownloadDirectory('0', '新目录'),
    ).rejects.toThrow('响应缺少目录 ID')
  })

  it('响应缺少目录名称时回退到提交名称', async () => {
    postMock.mockResolvedValue(jsonResponse({ state: true, cid: '456' }))

    await expect(createCloudDownloadDirectory('0', '提交名称')).resolves.toEqual({
      cid: '456',
      name: '提交名称',
    })
  })

  it('外部取消时返回清晰的取消错误', async () => {
    postMock.mockImplementation((_url, options) => pendingUntilAborted(options.signal))
    const controller = new AbortController()
    const request = createCloudDownloadDirectory('0', '新目录', controller.signal)

    controller.abort()

    await expect(request).rejects.toThrow('新建文件夹失败：请求已取消')
  })

  it('请求超时后返回清晰的超时错误', async () => {
    vi.useFakeTimers()
    postMock.mockImplementation((_url, options) => pendingUntilAborted(options.signal))
    const request = createCloudDownloadDirectory('0', '新目录')
    const assertion = expect(request).rejects.toThrow('新建文件夹失败：请求超时')

    await vi.advanceTimersByTimeAsync(10_000)
    await assertion
  })
})
