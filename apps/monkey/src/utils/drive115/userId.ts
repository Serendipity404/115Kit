type UserIdValue = string | number | null | undefined

interface CurrentUserSession {
  id?: UserIdValue
  uid?: UserIdValue
  user_id?: UserIdValue
}

export interface UserIdPageContext {
  USER_ID?: UserIdValue
  user_id?: UserIdValue
  sessionStorage?: Pick<Storage, 'getItem'>
}

function normalizeUserId(value: UserIdValue): string | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : null
  }
  if (typeof value === 'string') {
    return value.trim() || null
  }
  return null
}

function getSessionUserId(pageContext: UserIdPageContext): string | null {
  try {
    const source = pageContext.sessionStorage?.getItem('current_user')
    if (!source) {
      return null
    }
    const currentUser = JSON.parse(source) as CurrentUserSession | null
    if (!currentUser || typeof currentUser !== 'object') {
      return null
    }
    return normalizeUserId(currentUser.id)
      ?? normalizeUserId(currentUser.uid)
      ?? normalizeUserId(currentUser.user_id)
  }
  catch {
    return null
  }
}

/** 从 115 新旧页面环境中读取当前用户 ID。 */
export function get115UserId(pageContext: UserIdPageContext): string {
  const uid = normalizeUserId(pageContext.USER_ID)
    ?? normalizeUserId(pageContext.user_id)
    ?? getSessionUserId(pageContext)
  if (!uid) {
    throw new Error('无法获取用户 ID，请重新登录')
  }
  return uid
}
