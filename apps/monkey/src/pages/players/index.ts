import { GM_addStyle } from '$'
import { appLogger } from '@/utils/logger'
import {
  getPlayersVideoName,
  getPlayersVideoPickCode,
} from '@/utils/pageVersion'
import { goToPlayer } from '@/utils/route'

/** 日志 */
const logger = appLogger.sub('PlayersVideo')

/** 悬浮按钮样式 */
const BUTTON_STYLE = `
.master-native-player-btn {
  position: fixed;
  right: 24px;
  bottom: 40px;
  z-index: 99999;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px;
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #2777f8, #3a4783);
  border: none;
  border-radius: 20px;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(39, 119, 248, 0.4);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
  white-space: nowrap;
}
.master-native-player-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(39, 119, 248, 0.5);
}
.master-native-player-btn__icon {
  display: inline-flex;
  align-items: center;
  font-size: 16px;
  line-height: 1;
}
.master-native-player-btn__name {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 400;
  opacity: 0.85;
}
`

/**
 * 新版原生播放页
 * @description 在 115 原生播放页（/players/video/<pick_code>）添加
 * 悬浮「用 115Kit 播放」按钮，点击进入 115Kit 播放器
 */
export function playersVideoPage() {
  const pickCode = getPlayersVideoPickCode()
  if (!pickCode) {
    return
  }
  const name = getPlayersVideoName()

  GM_addStyle(BUTTON_STYLE)

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'master-native-player-btn'
  button.title = '使用 115Kit 播放器播放'
  button.innerHTML = `
    <span class="master-native-player-btn__icon">▶</span>
    <span>用 115Kit 播放</span>
  `
  if (name) {
    const filename = document.createElement('span')
    filename.className = 'master-native-player-btn__name'
    filename.textContent = name
    button.append(filename)
  }
  button.addEventListener('click', () => {
    logger.info('跳转 115Kit 播放器:', pickCode)
    goToPlayer({ pickCode }, true)
  })

  document.body.append(button)
}
