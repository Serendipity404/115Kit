import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function handlerFileUrl(name: string): URL {
  return new URL(`../../../../../scripts/potplayer-handler/${name}`, import.meta.url)
}

function readHandlerFile(name: string): string {
  return readFileSync(handlerFileUrl(name), 'utf8')
}

describe('potPlayer Windows handler', () => {
  it('使用合法且命名隔离的自定义协议，并直接注册版本化 helper', () => {
    const install = readHandlerFile('Install.ps1')
    const proxy = readHandlerFile('PotPlayerProxy.cs')

    expect(install).toContain('master115-potplayer')
    expect(proxy).toContain('master115-potplayer')
    expect(install).toContain('HKCU:\\Software\\Classes')
    expect(install).toContain('PotPlayerProxy-$sourceHash.exe')
    expect(install).toContain(`Set-Item -Path $commandKey -Value ('"{0}" "%1"'`)
    expect(install).not.toContain('powershell.exe')
    expect(existsSync(handlerFileUrl('Open.ps1'))).toBe(false)
  })

  it('支持自动发现、自定义路径和 Windows PowerShell 5.1 编译', () => {
    const install = readHandlerFile('Install.ps1')

    expect(install).toContain('Select-PotPlayerExecutable')
    expect(install).toContain('[string]$PotPlayerPath')
    expect(install).toContain('PotPlayerMini(64)?\\.exe')
    expect(install).toContain(`$PSVersionTable.PSEdition -ne 'Desktop'`)
    expect(install).toContain('Get-FileHash')
    expect(install).toContain('Add-Type')
    expect(install).toContain('System.Web.Extensions.dll')
    expect(install).toContain('Move-Item -LiteralPath $temporaryProxy')
    expect(install).toContain('New-ItemProperty -Path $settingsKey -Name PlayerPath')
    expect(install).toContain(`'115Master\\PotPlayerHandler'`)
  })

  it('代理限制协议、上游、header、回环入口和进程启动方式', () => {
    const proxy = readHandlerFile('PotPlayerProxy.cs')

    expect(proxy).toContain('protocolUrl.Length > 16384')
    expect(proxy).toContain('metadata.version != 2')
    expect(proxy).toContain('Authenticated playback requires HTTPS')
    expect(proxy).toContain('TcpListener(IPAddress.Loopback, 0)')
    expect(proxy).toContain('IsAllowed115Host')
    expect(proxy).toContain('IsPublicAddress')
    expect(proxy).toContain('request.AllowAutoRedirect = false')
    expect(proxy).toContain('request.Headers[HttpRequestHeader.AcceptEncoding] = "identity"')
    expect(proxy).toContain('request.UserAgent = _playback.UserAgent')
    expect(proxy).toContain('CookieContainer.SetCookies')
    expect(proxy).toContain('TaskCreationOptions.DenyChildAttach')
    expect(proxy).toContain('UseShellExecute = false')
    expect(proxy).not.toMatch(/Invoke-Expression|cmd(?:\.exe)?\s+\/c/iu)
  })

  it('代理实现 Range framing、通用错误和直接 self-test 入口', () => {
    const proxy = readHandlerFile('PotPlayerProxy.cs')
    const testProxy = readHandlerFile('Test-Proxy.ps1')

    expect(proxy).toContain('Content-Range')
    expect(proxy).toContain('Accept-Ranges')
    expect(proxy).toContain('Content-Length')
    expect(proxy).toContain('Connection: close')
    expect(proxy).toContain('status != 401 && status != 403 && status != 404 && status != 416')
    expect(proxy).toContain('args[0] == "--self-test"')
    expect(proxy).toContain('Concurrent Range forwarding failed')
    expect(proxy).toContain('Cross-origin Cookie stripping failed')
    expect(testProxy).toContain(`$PSVersionTable.PSEdition -ne 'Desktop'`)
    expect(testProxy).toContain('& $temporaryProxy --self-test')
    expect(proxy).not.toContain('Console.WriteLine(playback.VideoUri')
    expect(proxy).not.toContain('Console.WriteLine(_playback.AuthCookie')
  })

  it('卸载器先移除协议和配置，并报告活动 helper 残留', () => {
    const uninstall = readHandlerFile('Uninstall.ps1')

    expect(uninstall).toContain('HKCU:\\Software\\Classes\\master115-potplayer')
    expect(uninstall).toContain('HKCU:\\Software\\115Master\\PotPlayerHandler')
    expect(uninstall).toContain(`'115Master\\PotPlayerHandler'`)
    expect(uninstall).toContain('A proxy helper is still in use')
  })
})
