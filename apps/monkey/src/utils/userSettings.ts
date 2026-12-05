import type { CleanRuleItem } from '@/types/fileTools'
import type { VideoPlayer } from '@/utils/videoPlayer.core'
import { GM_getValue, GM_setValue, unsafeWindow } from '$'
import { isWindows } from '@/utils/platform'
import {
  DEFAULT_VIDEO_PLAYER,
  normalizeVideoPlayer,
  resolveEffectiveVideoPlayer,
} from '@/utils/videoPlayer.core'

/** 用户设置接口 */
interface Settings {
  /** 启动文件列表预览 */
  enableFilelistPreview: boolean
  /** 云下载弹框默认保存到当前所在目录 */
  cloudDownloadUseCurrentDirectory: boolean
  /** 文件列表默认视频播放器 */
  defaultVideoPlayer: VideoPlayer
  /** 清理文件自定义规则（未保存时为 undefined，对话框使用内置默认） */
  cleanRules?: {
    suffixes: CleanRuleItem[]
    keywords: CleanRuleItem[]
    folderKeywords?: string[]
  }
}

/** 用户设置存储命名空间 */
const USER_SETTINGS_NAMESPACE = 'USER_SETTINGS'

/** 默认设置 */
const DEFAULT_SETTINGS: Settings = {
  enableFilelistPreview: true,
  cloudDownloadUseCurrentDirectory: false,
  defaultVideoPlayer: DEFAULT_VIDEO_PLAYER,
}

/** 监听任务接口 */
interface WatchTask<K extends keyof Settings> {
  key: K
  callback: (oldValue: Settings[K], newValue: Settings[K]) => void
}

/** 任意监听任务 */
type AnyWatchTask = WatchTask<keyof Settings>

/**
 * 全局共享 key
 * @description 脚本可能被多次注入执行（如 Violentmonkey 重复注入/SPA 重导航），
 * 若每次执行都新建 UserSettings 实例，watch 回调只在本实例触发，
 * 会导致「按钮切换设置、封面监听不到」的分裂问题。这里在页面全局共享同一实例。
 */
const USER_SETTINGS_GLOBAL_KEY = '__115master_user_settings__'

/**
 * 用户设置
 */
export class UserSettings {
  value!: Settings
  private watchTasks: AnyWatchTask[] = []
  constructor() {
    const globalObj = (unsafeWindow ?? window) as unknown as Record<string, unknown>
    const existing = globalObj[USER_SETTINGS_GLOBAL_KEY] as
      | UserSettings
      | undefined
    // 复用同一页面已创建的实例，保证 watch 跨执行生效
    if (existing) {
      return existing
    }
    this.value = this.create()
    globalObj[USER_SETTINGS_GLOBAL_KEY] = this
  }

  /** 监听设置 */
  watch<K extends keyof Settings>(
    key: K,
    callback: (oldValue: Settings[K], newValue: Settings[K]) => void,
  ) {
    /** 可选字段（cleanRules）使 Settings[K] 含 undefined，赋值给 AnyWatchTask 需类型收窄 */
    const watchTask = { key, callback } as AnyWatchTask
    this.watchTasks.push(watchTask)

    /** 返回取消监听的函数 */
    return () => {
      const index = this.watchTasks.indexOf(watchTask)
      if (index > -1) {
        this.watchTasks.splice(index, 1)
      }
    }
  }

  /** 创建用户设置 */
  private create() {
    const value = GM_getValue<Partial<Settings>>(USER_SETTINGS_NAMESPACE, {})
    const userSettings: Settings = {
      ...DEFAULT_SETTINGS,
      ...value,
      defaultVideoPlayer: normalizeVideoPlayer(value.defaultVideoPlayer),
    }
    const proxy = new Proxy(userSettings, {
      get: (target, key) => {
        return Reflect.get(target, key)
      },
      set: (target, key, newValue) => {
        const settingKey = key as keyof Settings
        const oldValue = target[settingKey]
        Reflect.set(target, key, newValue)
        const updatedValue = target[settingKey]
        GM_setValue(USER_SETTINGS_NAMESPACE, target)
        // 触发相关的watch回调
        this.watchTasks.forEach((task) => {
          if (task.key === settingKey) {
            task.callback(oldValue as never, updatedValue as never)
          }
        })

        return true
      },
    })
    return proxy
  }
}

/** 用户设置实例 */
export const userSettings = new UserSettings()

/**
 * 读取最新的默认视频播放器
 * @description 旧版页面的顶部工具栏与文件列表位于不同 frame，直接从 GM 存储读取可保证切换后立即生效。
 */
export function getDefaultVideoPlayer(): VideoPlayer {
  const value = GM_getValue<Partial<Settings>>(USER_SETTINGS_NAMESPACE, {})
  const player = normalizeVideoPlayer(value.defaultVideoPlayer)
  return resolveEffectiveVideoPlayer(player, isWindows)
}
