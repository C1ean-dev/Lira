import { Capacitor } from '@capacitor/core'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { isNewerVersion, UpdateService, CURRENT_APP_VERSION } from '../../services/updateService'
import * as platform from '../../utils/platform'

const nativeUpdater = vi.hoisted(() => ({
  getAppVersion: vi.fn(),
  fetchUpdateMetadata: vi.fn(),
}))

vi.mock('@capacitor/core', async (importOriginal) => ({
  ...await importOriginal<typeof import('@capacitor/core')>(),
  registerPlugin: () => nativeUpdater,
}))

describe('Android native update metadata', () => {
  const cacheUrl = 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest'
  const githubUrl = 'https://api.github.com/repos/C1ean-dev/Lira/releases/latest'
  const apkUrl = 'https://github.com/C1ean-dev/Lira/releases/download/v2.0.0/Lira-v2.0.0.apk'
  const githubRelease = { body: JSON.stringify({
    tag_name: 'v2.0.0',
    assets: [{ name: 'Lira-v2.0.0.apk', browser_download_url: apkUrl }],
  }) }

  beforeEach(() => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
    vi.spyOn(platform, 'isAndroid').mockReturnValue(true)
    nativeUpdater.getAppVersion.mockResolvedValue({ versionName: '1.0.0' })
    nativeUpdater.fetchUpdateMetadata.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('uses the native client for both sources and selects the GitHub APK after a cache failure', async () => {
    const browserFetch = vi.spyOn(globalThis, 'fetch')
    nativeUpdater.fetchUpdateMetadata
      .mockRejectedValueOnce(new Error('cache TLS failed'))
      .mockResolvedValueOnce(githubRelease)

    await expect(UpdateService.checkForUpdates()).resolves.toMatchObject({
      hasUpdate: true, latestVersion: 'v2.0.0', downloadUrl: apkUrl,
    })
    expect(nativeUpdater.fetchUpdateMetadata.mock.calls).toEqual([[{ url: cacheUrl }], [{ url: githubUrl }]])
    expect(browserFetch).not.toHaveBeenCalled()
  })

  it('reports a failed check after the native requests time out', async () => {
    vi.useFakeTimers()
    const browserFetch = vi.spyOn(globalThis, 'fetch')
    nativeUpdater.fetchUpdateMetadata.mockImplementation(() => new Promise(() => {}))

    const result = UpdateService.checkForUpdates()
    await vi.advanceTimersByTimeAsync(65000)
    expect(nativeUpdater.fetchUpdateMetadata).toHaveBeenLastCalledWith({ url: githubUrl })
    await vi.advanceTimersByTimeAsync(15000)

    await expect(result).resolves.toMatchObject({ checkFailed: true, hasUpdate: false })
    expect(browserFetch).not.toHaveBeenCalled()
  })
})

describe('Update Service & Version Checker', () => {
  it('preserves the download reason without showing Electron transport details', async () => {
    const previous = (globalThis as any).window
    ;(globalThis as any).window = { electronAPI: { downloadUpdate: vi.fn().mockRejectedValue(new Error("Error invoking remote method 'download-update': Error: Sem espaço no disco para salvar a atualização.")) } }
    try {
      await expect(UpdateService.downloadUpdate('https://example.com/setup.exe')).rejects.toThrow(/^Sem espaço no disco para salvar a atualização\.$/)
    } finally { (globalThis as any).window = previous }
  })
  it('should accurately compare semver versions', () => {
    expect(isNewerVersion('v1.0.1', '1.0.0')).toBe(true)
    expect(isNewerVersion('v1.1.0', '1.0.9')).toBe(true)
    expect(isNewerVersion('v2.0.0', '1.9.9')).toBe(true)
    expect(isNewerVersion('v1.0.0', '1.0.0')).toBe(false)
    expect(isNewerVersion('v0.9.9', '1.0.0')).toBe(false)
  })

  it('detects an update when the Render cache version is newer', async () => {
    const mockRelease = {
      tag_name: 'v2.0.0',
      name: 'Release v2.0.0',
      body: 'Bug fixes and performance improvements',
      html_url: 'https://github.com/C1ean-dev/Lira/releases/tag/v2.0.0',
      assets: [
        {
          name: 'Lira-Setup-2.0.0.exe',
          browser_download_url: 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/100',
        },
      ],
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockRelease,
    } as any)

    const updateInfo = await UpdateService.checkForUpdates()

    expect(updateInfo.hasUpdate).toBe(true)
    expect(updateInfo.latestVersion).toBe('v2.0.0')
    expect(updateInfo.downloadUrl).toBe(
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/100'
    )
    expect(updateInfo.releaseNotes).toBe('Bug fixes and performance improvements')
  })

  it('should report no update when current version is already up to date', async () => {
    const mockRelease = {
      tag_name: `v${CURRENT_APP_VERSION}`,
      name: `Release v${CURRENT_APP_VERSION}`,
      body: 'Initial release',
      html_url: `https://github.com/C1ean-dev/Lira/releases/tag/v${CURRENT_APP_VERSION}`,
      assets: [],
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockRelease,
    } as any)

    const updateInfo = await UpdateService.checkForUpdates()

    expect(updateInfo.hasUpdate).toBe(false)
  })

  it('delegates downloadUpdate to window.electronAPI when running in Electron', async () => {
    const downloadMock = vi.fn().mockResolvedValue(true)
    ;(globalThis as any).window = {
      electronAPI: {
        isElectron: true,
        downloadUpdate: downloadMock,
      },
    }

    const res = await UpdateService.downloadUpdate('https://example.com/update.exe')
    expect(res).toBe(true)
    expect(downloadMock).toHaveBeenCalledWith('https://example.com/update.exe')

    delete (globalThis as any).window
  })

  it('delegates applyUpdate to window.electronAPI when running in Electron', async () => {
    const applyMock = vi.fn().mockResolvedValue(true)
    ;(globalThis as any).window = {
      electronAPI: {
        isElectron: true,
        applyUpdate: applyMock,
      },
    }

    const res = await UpdateService.applyUpdate('https://github.com/release')
    expect(res).toBe(true)
    expect(applyMock).toHaveBeenCalledWith(undefined)

    await UpdateService.applyUpdate('https://github.com/release', 'v1.0.79')
    expect(applyMock).toHaveBeenCalledWith('v1.0.79')

    await UpdateService.applyUpdate('v1.0.79', 'https://github.com/release')
    expect(applyMock).toHaveBeenCalledWith('v1.0.79')

    await UpdateService.applyUpdate('v1.0.79')
    expect(applyMock).toHaveBeenCalledWith('v1.0.79')

    delete (globalThis as any).window
  })

  it('detects .apk asset when running on Android', async () => {
    const isAndroidSpy = vi.spyOn(platform, 'isAndroid').mockReturnValue(true)

    const mockRelease = {
      tag_name: 'v2.0.0',
      name: 'Release v2.0.0',
      body: 'Android APK update',
      html_url: 'https://github.com/C1ean-dev/Lira/releases/tag/v2.0.0',
      assets: [
        {
          name: 'Lira-Setup-2.0.0.exe',
          browser_download_url: 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/100',
        },
        {
          name: 'Lira-v2.0.0.apk',
          browser_download_url: 'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/101',
        },
      ],
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockRelease,
    } as any)

    const updateInfo = await UpdateService.checkForUpdates()

    expect(updateInfo.hasUpdate).toBe(true)
    expect(updateInfo.downloadUrl).toBe(
      'https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/assets/101'
    )

    isAndroidSpy.mockRestore()
  })

  it('retrieves native version from AppUpdatePlugin on Android when available', async () => {
    const isAndroidSpy = vi.spyOn(platform, 'isAndroid').mockReturnValue(true)
    const mockPlugin: any = {
      getAppVersion: vi.fn().mockResolvedValue({
        versionName: '1.1.99',
        versionCode: 101099,
      }),
    }

    const version = await UpdateService.getCurrentVersion(mockPlugin)
    expect(version).toBe('1.1.99')
    expect(mockPlugin.getAppVersion).toHaveBeenCalled()

    isAndroidSpy.mockRestore()
  })

  it('resolves direct manual download url from updateInfo or version tag', () => {
    // 1. When downloadUrl is explicitly present
    const withDirectUrl = {
      hasUpdate: true,
      currentVersion: '1.0.0',
      latestVersion: '1.1.109',
      releaseName: 'v1.1.109',
      releaseNotes: '',
      downloadUrl: 'https://github.com/C1ean-dev/Lira/releases/download/v1.1.109/Lira.Setup.1.1.109.exe',
      releaseUrl: 'https://github.com/C1ean-dev/Lira/releases/tag/v1.1.109',
    }
    expect(UpdateService.getManualDownloadUrl(withDirectUrl)).toBe(
      'https://github.com/C1ean-dev/Lira/releases/download/v1.1.109/Lira.Setup.1.1.109.exe'
    )

    // 2. When downloadUrl is missing, construct direct download exe URL from latestVersion
    const withoutDirectUrl = {
      hasUpdate: true,
      currentVersion: '1.0.0',
      latestVersion: 'v1.1.109',
      releaseName: 'v1.1.109',
      releaseNotes: '',
      downloadUrl: null,
      releaseUrl: 'https://github.com/C1ean-dev/Lira/releases/tag/v1.1.109',
    }
    expect(UpdateService.getManualDownloadUrl(withoutDirectUrl)).toBe(
      'https://github.com/C1ean-dev/Lira/releases/download/v1.1.109/Lira.Setup.1.1.109.exe'
    )

    // 3. Fallback when updateInfo is null
    expect(UpdateService.getManualDownloadUrl(null)).toBe(
      'https://github.com/C1ean-dev/Lira/releases/latest'
    )
  })

  it('opens manual download url via electronAPI.openExternal or window.open', async () => {
    const openExternalMock = vi.fn().mockResolvedValue(undefined)
    ;(globalThis as any).window = {
      electronAPI: {
        openExternal: openExternalMock,
      },
    }

    await UpdateService.openManualDownload({
      hasUpdate: true,
      currentVersion: '1.0.0',
      latestVersion: '1.1.109',
      releaseName: '',
      releaseNotes: '',
      downloadUrl: 'https://github.com/C1ean-dev/Lira/releases/download/v1.1.109/Lira.Setup.1.1.109.exe',
      releaseUrl: '',
    })

    expect(openExternalMock).toHaveBeenCalledWith(
      'https://github.com/C1ean-dev/Lira/releases/download/v1.1.109/Lira.Setup.1.1.109.exe'
    )

    // Fallback to window.open when electronAPI is not present
    const openSpy = vi.fn()
    ;(globalThis as any).window = { open: openSpy }

    await UpdateService.openManualDownload(null)
    expect(openSpy).toHaveBeenCalledWith('https://github.com/C1ean-dev/Lira/releases/latest', '_blank')

    delete (globalThis as any).window
  })
})

