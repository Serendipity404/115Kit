import type { VideoPlayer } from '@/utils/videoPlayer.core'
import { isWindows } from '@/utils/platform'
import { showToast } from '@/utils/toast'
import { getDefaultVideoPlayer, userSettings } from '@/utils/userSettings'
import { VIDEO_PLAYER_OPTIONS } from '@/utils/videoPlayer.core'

/** 默认播放器菜单控制器 */
export type VideoPlayerMenuController = Readonly<{
  element: HTMLDivElement
  trigger: HTMLButtonElement
  close: () => void
  destroy: () => void
}>

/**
 * 创建默认播放器选择菜单
 * @description 新旧文件列表共用行为，调用方只需给 trigger 追加页面原生按钮类。
 */
export function createVideoPlayerMenu(): VideoPlayerMenuController {
  const element = document.createElement('div')
  element.className = 'master-player-selector'

  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'master-player-selector__trigger'
  trigger.title = '选择文件列表默认播放器'
  trigger.setAttribute('aria-haspopup', 'menu')
  trigger.setAttribute('aria-expanded', 'false')

  const triggerIcon = document.createElement('span')
  triggerIcon.className = 'master-player-selector__icon'
  triggerIcon.textContent = '▶'
  const triggerLabel = document.createElement('span')
  triggerLabel.className = 'master-player-selector__label'
  const chevron = document.createElement('span')
  chevron.className = 'master-player-selector__chevron'
  chevron.textContent = '▾'
  trigger.append(triggerIcon, triggerLabel, chevron)

  const panel = document.createElement('div')
  panel.className = 'master-player-selector__panel'
  panel.setAttribute('role', 'menu')
  panel.hidden = true

  const options = VIDEO_PLAYER_OPTIONS.filter(
    option => option.value !== 'potplayer' || isWindows,
  )
  const buttons = new Map<VideoPlayer, HTMLButtonElement>()

  const close = () => {
    panel.hidden = true
    trigger.classList.remove('active')
    trigger.setAttribute('aria-expanded', 'false')
  }
  const sync = (player = getDefaultVideoPlayer()) => {
    const current = VIDEO_PLAYER_OPTIONS.find(option => option.value === player)
    triggerLabel.textContent = `默认：${current?.label ?? '115Master'}`
    for (const [value, button] of buttons) {
      const selected = value === player
      button.classList.toggle('active', selected)
      button.setAttribute('aria-checked', String(selected))
      const state = button.querySelector<HTMLElement>(
        '.master-player-selector__state',
      )
      if (state) {
        state.textContent = selected ? '当前' : ''
      }
    }
  }

  for (const option of options) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'master-player-selector__item'
    button.dataset.player = option.value
    button.setAttribute('role', 'menuitemradio')

    const label = document.createElement('span')
    label.className = 'master-player-selector__item-label'
    label.textContent = option.label
    const state = document.createElement('span')
    state.className = 'master-player-selector__state'
    button.append(label, state)
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      userSettings.value.defaultVideoPlayer = option.value
      sync(option.value)
      close()
      showToast(`默认播放器已切换为 ${option.label}`, 'success', {
        replaceKey: 'default-video-player',
      })
    })
    buttons.set(option.value, button)
    panel.append(button)
  }

  const toggle = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
    const open = panel.hidden
    panel.hidden = !open
    trigger.classList.toggle('active', open)
    trigger.setAttribute('aria-expanded', String(open))
    if (open) {
      sync()
    }
  }
  const handlePointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && !element.contains(event.target)) {
      close()
    }
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !panel.hidden) {
      close()
      trigger.focus()
    }
  }

  trigger.addEventListener('click', toggle)
  document.addEventListener('pointerdown', handlePointerDown)
  document.addEventListener('keydown', handleKeyDown)
  const unwatch = userSettings.watch('defaultVideoPlayer', () => {
    sync()
  })

  element.append(trigger, panel)
  sync()

  return {
    element,
    trigger,
    close,
    destroy: () => {
      unwatch()
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      element.remove()
    },
  }
}
