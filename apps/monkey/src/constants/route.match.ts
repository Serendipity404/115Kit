import { DL_HOST_155, NORMAL_HOST_155 } from './115'

const ROUTE_MATCH = {
  HOME: `*://${NORMAL_HOST_155}/?*`,
  /** 新版 115 网盘页 */
  STORAGE: `*://${NORMAL_HOST_155}/storage/*`,
  /** 新版 115 原生播放页 */
  PLAYERS_VIDEO: `*://${NORMAL_HOST_155}/players/video/*`,
  VIDEO: `*://${NORMAL_HOST_155}/web/lixian/master/video/*`,
  MAGNET: `*://${NORMAL_HOST_155}/web/lixian/master/magnet/*`,
  VIDEO_TOKEN: `*://${DL_HOST_155}/video/token`,
}

export default ROUTE_MATCH
