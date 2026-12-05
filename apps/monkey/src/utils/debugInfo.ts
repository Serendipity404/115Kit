import { GM_info } from '$'
import { appLogger } from './logger'

/**
 * 调试信息
 */
export class DebugInfo {
  logger = appLogger.sub('DebugInfo')

  constructor() {
  }

  bootstrapInfo() {
    this.logger.info(
      `
${GM_info.script.name} 启动成功
版本: ${GM_info.script.version}
描述: ${GM_info.script.description}
开始执行脚本时间：${performance.now()} ms
refferer: ${window.location.href}`,
    )
  }
}

export const debugInfo = new DebugInfo()
