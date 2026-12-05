import { NORMAL_URL_115 } from '@/constants/115'

/** 双击间隔阈值（毫秒），双击的第二次 click 忽略，避免重复打开播放器 */
export const DBL_CLICK_INTERVAL_MS = 400

/**
 * 构造新版原生播放页地址
 */
export function buildNativePlayerUrl(pickCode: string): string {
  return new URL(`/players/video/${pickCode}`, NORMAL_URL_115).href
}

/**
 * 判断是否为双击（距上次点击过近）
 */
export function isDoubleClick(
  lastTime: number,
  now: number,
  interval = DBL_CLICK_INTERVAL_MS,
): boolean {
  return now - lastTime < interval
}
