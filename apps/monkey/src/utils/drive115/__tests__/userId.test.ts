import { describe, expect, it, vi } from 'vitest'
import { get115UserId } from '../userId'

function createSessionStorage(value: string | null) {
  return {
    getItem: vi.fn(() => value),
  }
}

describe('get115UserId', () => {
  it('优先使用旧版页面全局 USER_ID', () => {
    const sessionStorage = createSessionStorage('{"id":"session-user"}')

    expect(get115UserId({
      USER_ID: ' 10001 ',
      user_id: '10002',
      sessionStorage,
    })).toBe('10001')
    expect(sessionStorage.getItem).not.toHaveBeenCalled()
  })

  it('兼容全局 user_id 和数字 ID', () => {
    expect(get115UserId({ user_id: 10002 })).toBe('10002')
  })

  it('在全局变量缺失时读取 current_user.id', () => {
    expect(get115UserId({
      sessionStorage: createSessionStorage('{"id":"100265262"}'),
    })).toBe('100265262')
    expect(get115UserId({
      sessionStorage: createSessionStorage('{"id":100265262}'),
    })).toBe('100265262')
  })

  it('兼容 current_user 的 uid 和 user_id 字段', () => {
    expect(get115UserId({
      sessionStorage: createSessionStorage('{"uid":"20001"}'),
    })).toBe('20001')
    expect(get115UserId({
      sessionStorage: createSessionStorage('{"user_id":20002}'),
    })).toBe('20002')
  })

  it('忽略空全局变量并回退到 current_user', () => {
    expect(get115UserId({
      USER_ID: ' ',
      user_id: '',
      sessionStorage: createSessionStorage('{"id":"30001"}'),
    })).toBe('30001')
  })

  it('在 current_user 损坏或没有有效身份时抛出统一错误', () => {
    for (const value of ['{broken', 'null', '{}', '{"id":""}']) {
      expect(() => get115UserId({
        sessionStorage: createSessionStorage(value),
      })).toThrow('无法获取用户 ID，请重新登录')
    }
  })

  it('隔离 sessionStorage 访问异常', () => {
    const sessionStorage = {
      getItem: vi.fn(() => {
        throw new DOMException('denied', 'SecurityError')
      }),
    }

    expect(() => get115UserId({ sessionStorage }))
      .toThrow('无法获取用户 ID，请重新登录')
  })
})
