import { Capacitor, registerPlugin } from '@capacitor/core'
import { isAndroid } from '../utils/platform'
import { CURRENT_APP_VERSION } from '../utils/appVersion'

import { checkCachedUpdate, GITHUB_REPO } from './updateCheck'
import type { UpdateInfo } from './updateCheck'
export { GITHUB_REPO, isNewerVersion } from './updateCheck'
export type { UpdateInfo } from './updateCheck'

export interface UpdateProgress {
  percent: number
  downloaded: number
  total: number
}

export interface AppUpdatePluginInterface {
  getAppVersion(): Promise<{ versionName?: string; versionCode?: number }>
  fetchUpdateMetadata(options: { url: string }): Promise<{ body: string }>
  canRequestPackageInstalls(): Promise<{ canInstall: boolean }>
  openInstallPermissionSettings(): Promise<{ success: boolean }>
  downloadAndInstallApk(options: { downloadUrl: string; targetVersion?: string }): Promise<{ success: boolean; path?: string }>
  installApk(): Promise<{ success: boolean }>
  addListener(
    eventName: 'onUpdateProgress',
    listenerFunc: (progress: { percent: number; downloaded: number; total: number }) => void
  ): Promise<any>
}

export const AppUpdate = registerPlugin<AppUpdatePluginInterface>('AppUpdatePlugin')

function fetchAndroidUpdateMetadata(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return new Promise((resolve, reject) => {
    const signal = init?.signal
    const abort = () => reject(new DOMException('A consulta da atualização foi cancelada.', 'AbortError'))
    if (signal?.aborted) {
      abort()
      return
    }
    signal?.addEventListener('abort', abort, { once: true })
    void AppUpdate.fetchUpdateMetadata({ url: String(input) })
      .then(({ body }) => new Response(body))
      .then(resolve, reject)
      .finally(() => signal?.removeEventListener('abort', abort))
  })
}

export { CURRENT_APP_VERSION } from '../utils/appVersion'

export class UpdateService {
  static async getCurrentVersion(pluginOverride?: AppUpdatePluginInterface): Promise<string> {
    if (isAndroid()) {
      try {
        const plugin = pluginOverride || AppUpdate
        const res = await plugin.getAppVersion()
        if (res && res.versionName && res.versionName.trim()) {
          return res.versionName.trim()
        }
      } catch {}
    }
    return CURRENT_APP_VERSION
  }

  static async checkForUpdates(): Promise<UpdateInfo> {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.checkForUpdates === 'function'
    ) {
      return await window.electronAPI.checkForUpdates()
    }

    const currentVersion = await UpdateService.getCurrentVersion()

    const nativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
    const { assetSize: _assetSize, ...info } = await checkCachedUpdate(
      currentVersion,
      isAndroid() ? 'android' : 'windows',
      nativeAndroid ? fetchAndroidUpdateMetadata : undefined,
    )
    return info
  }

  static async downloadUpdate(downloadUrl: string | null, targetVersion?: string): Promise<boolean> {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      downloadUrl &&
      typeof window.electronAPI.downloadUpdate === 'function'
    ) {
      try {
        return targetVersion !== undefined
          ? await window.electronAPI.downloadUpdate(downloadUrl, targetVersion)
          : await window.electronAPI.downloadUpdate(downloadUrl)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao baixar a atualização.'
        throw new Error(message.replace(/^Error invoking remote method 'download-update':\s*(?:Error:\s*)?/, ''))
      }
    }

    if (isAndroid() && downloadUrl) {
      return true
    }

    return true
  }

  static async applyUpdate(targetVersionOrReleaseUrl?: string, fallbackUrlOrVersion?: string): Promise<boolean> {
    const isFirstUrl = targetVersionOrReleaseUrl?.startsWith('http')
    const isSecondUrl = fallbackUrlOrVersion?.startsWith('http')

    const targetVersion = isFirstUrl ? (isSecondUrl ? undefined : fallbackUrlOrVersion) : targetVersionOrReleaseUrl
    const releaseUrl = isFirstUrl ? targetVersionOrReleaseUrl : (isSecondUrl ? fallbackUrlOrVersion : undefined)

    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.applyUpdate === 'function'
    ) {
      return await window.electronAPI.applyUpdate(targetVersion)
    }

    if (isAndroid()) {
      try {
        const res = await AppUpdate.installApk()
        return !!res.success
      } catch {}
    }

    if (releaseUrl) {
      if (
        typeof window !== 'undefined' &&
        window.electronAPI &&
        typeof window.electronAPI.openExternal === 'function'
      ) {
        await window.electronAPI.openExternal(releaseUrl)
      } else if (typeof window !== 'undefined') {
        window.open(releaseUrl, '_blank')
      }
    }
    return true
  }

  static async isUpdateDownloaded(targetVersion?: string): Promise<boolean> {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.isUpdateDownloaded === 'function'
    ) {
      return await window.electronAPI.isUpdateDownloaded(targetVersion)
    }
    return false
  }

  static onUpdateDownloaded(callback: (payload?: { installerPath?: string; version?: string }) => void): () => void {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.onUpdateDownloaded === 'function'
    ) {
      return window.electronAPI.onUpdateDownloaded(callback)
    }
    return () => {}
  }

  static async installUpdate(downloadUrl: string | null, releaseUrl: string, targetVersion?: string): Promise<boolean> {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      downloadUrl &&
      typeof window.electronAPI.downloadAndInstallUpdate === 'function'
    ) {
      return await window.electronAPI.downloadAndInstallUpdate(downloadUrl, targetVersion)
    }

    if (isAndroid() && downloadUrl) {
      try {
        const res = await AppUpdate.downloadAndInstallApk({ downloadUrl, targetVersion })
        return !!res.success
      } catch (e: any) {
        console.error('[UpdateService] Error executing Android in-app update:', e)
        return false
      }
    }

    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.openExternal === 'function'
    ) {
      await window.electronAPI.openExternal(releaseUrl)
    } else if (typeof window !== 'undefined') {
      const targetUrl = isAndroid() && downloadUrl ? downloadUrl : releaseUrl
      window.open(targetUrl, '_blank')
    }
    return true
  }

  static async openExternalUrl(url: string): Promise<void> {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.openExternal === 'function'
    ) {
      await window.electronAPI.openExternal(url)
    } else if (typeof window !== 'undefined') {
      window.open(url, '_blank')
    }
  }

  static getManualDownloadUrl(updateInfo?: UpdateInfo | null): string {
    if (updateInfo?.downloadUrl) {
      return updateInfo.downloadUrl
    }
    if (updateInfo?.latestVersion) {
      const cleanVer = updateInfo.latestVersion.replace(/^v/i, '').trim()
      const tag = `v${cleanVer}`
      if (isAndroid()) {
        return `https://github.com/${GITHUB_REPO}/releases/download/${tag}/Lira-v${cleanVer}.apk`
      }
      return `https://github.com/${GITHUB_REPO}/releases/download/${tag}/Lira.Setup.${cleanVer}.exe`
    }
    return updateInfo?.releaseUrl || `https://github.com/${GITHUB_REPO}/releases/latest`
  }

  static async openManualDownload(updateInfo?: UpdateInfo | null): Promise<void> {
    const url = this.getManualDownloadUrl(updateInfo)
    await this.openExternalUrl(url)
  }

  static onProgress(callback: (progress: UpdateProgress) => void): () => void {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.onUpdateProgress === 'function'
    ) {
      return window.electronAPI.onUpdateProgress(callback)
    }

    if (isAndroid()) {
      let handle: any = null
      AppUpdate.addListener('onUpdateProgress', (progress) => {
        callback(progress)
      }).then((h) => {
        handle = h
      }).catch(() => {})

      return () => {
        if (handle && typeof handle.remove === 'function') {
          handle.remove()
        }
      }
    }

    return () => {}
  }
}
