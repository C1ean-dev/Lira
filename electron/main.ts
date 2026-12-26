import { app, BrowserWindow, ipcMain, desktopCapturer, session, shell, screen, Notification, powerMonitor, Tray, Menu, nativeImage, clipboard, protocol, safeStorage } from 'electron'
import { createBoardFontHandler } from './boardFontProtocol'
import path from 'path'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'url'
import type { IpcMainInvokeEvent } from 'electron'
import fs from 'fs'
import dgram from 'dgram'
import { spawn, exec, execFileSync, execFile } from 'child_process'
import { release as getOsRelease } from 'os'
import { guardIpcMain } from './ipcGuard'
import {
  allowLlmEndpointUrl,
  allowWindowsReleaseUrl,
  applyContentSecurityPolicyHeaders,
  externalAppLink,
  externalWebUrl,
  isAppDocument,
  sanitizeLlmRequestHeaders,
} from './securityPolicy'

declare const __LIRA_TURN_CREDENTIALS_URL__: string | undefined
declare const __LIRA_METERED_TURN_CREDENTIALS_URL__: string | undefined
import { chatMessageSchema, savedSpaceSchema, userPresenceSchema } from '../src/validation/schemas'
import { findCaptureDisplay, getCaptureDisplayPoint } from './captureDisplay'
import { findGStreamerRuntime, getGStreamerMonitorHandle, launchGStreamer, resolveGStreamerSource, warmupGStreamerRegistry } from './gstreamerLive'
import { gstreamerSignalSchema } from '../src/media/gstreamerProtocol'
import { createLogBundle } from './logBundle'
import { createGithubIssue } from './githubIssue'
import { logErrorWith } from './logWriter'
import { buildMainContext, summarizeGpu } from './mainContext'
import { describeProcessGone } from './processGone'
import { createSymbolicator } from './stackSymbolicator'
import type { ErrorReport } from '../src/utils/errorReport'
import { appTrail } from '../src/utils/breadcrumbs'
import { createErrorReporter } from '../src/utils/errorReporter'
import { setupSingleInstanceLock } from './singleInstance'
import { resolveAppInstance } from './appInstance'
import { setupSpaceInviteHandling } from './spaceInviteInbox'
import { registerSpaceInviteProtocol } from './spaceInviteProtocol'
import { TrayManager, AppSettings, DEFAULT_APP_SETTINGS, readSettingsFromDisk } from './trayManager'
import { createLogWriter, installConsoleCapture, installProcessErrorCapture } from './logWriter'
import { readNativeDataFile } from './nativeDataFile'
import { readAssetAtlas, writeAssetAtlasLatest } from './assetAtlasFile'
import { readIndividualLibrary, writeIndividualLibraryLatest, stageBundledLibraryImages } from './individualLibraryFile'
import { ensureNativeSpacesFile, readNativeSpacesFile, writeNativeSpacesFileLatest } from './nativeSpacesFile'
import {
  deleteSpace as deleteModularSpace,
  importLegacySpaces as importLegacyModularSpaces,
  readSpaceMap as readModularSpaceMap,
  readSpacesIndex as readModularSpacesIndex,
  updateSpaceMetadata as updateModularSpaceMetadata,
  writeSpace as writeModularSpace,
} from './spacesStoreFile'
import { createStartupTimer } from './startupTimer'
import { startCpuProfile } from './startupProfile'
import { sanitizeRecords } from '../src/utils/logFormat'
import { SpotifyBrowserController, closeSpotifyPlayerBrowser, findSpotifyBrowser, querySpotifyBrowserWindow, querySpotifyBrowserProcess } from './spotifyBrowser'
import { SpotifyLoginController, closeSpotifyDebugBrowser } from './spotifyLogin'
import { prepareSpotifyBrowser } from './spotifyBrowserReady'
import { SpotifyPlaybackController } from './spotifyPlayback'
import { SpotifyTabAudioController } from './spotifyTabAudio'
import { connectPlayback, playbackJson } from './spotifyPlaybackTransport'
import type { SpotifyPlaybackCommand } from '../src/types/spotifyPlayback'
import { SpotifyWindowHost } from './spotifyWindowHost'
import { SpotifyNativeWindowBridge } from './spotifyNativeWindow'
import { resolveSpotifyDjIconPath } from './spotifyDjIcon'
import {
  createThrottledProgressEmitter,
  createUpdateDownloadGate,
  createVerifiedReleaseRegistry,
  singleFlightDownload,
} from './updateDownload'
import { checkCachedUpdate } from '../src/services/updateCheck'
import { downloadUpdateFile, updateDownloadErrorMessage } from './updateFileDownload'
import { pinnedUpdateFetch } from './updateTlsPinning'
import { authenticateWindowsInstaller } from './windowsUpdateSignature'
import {
  fetchWindowsUpdateMetadata,
  getIncrementalStageDir,
  prepareIncrementalUpdate,
  readStagedIncrementalPlan,
  type IncrementalStageResult,
} from './incrementalUpdater'
import {
  checkAndSignalActiveApplier,
  clearUpdateBackups,
  getInstallDirFromExecPath,
  getUpdateBackupStatus,
  hasUpdaterScripts,
  isPostUpdateArgv,
  isStartupUpdateArgv,
  launchIncrementalApplier,
  runStartupUpdateRoutine,
} from './startupAutoUpdate'
import { runtimeAssetPath } from './assetPaths'
import { getLanAddresses, startLocalSignalingServer } from './lanSignaling'
import { connectLanSignaling, createLanTls } from './lanTls'
import { RANDOM_HOST_PEER_ID, type LanRegistration, type LanSocketCommand, type LanSocketEvent } from '../src/p2p/lanProtocol'
import { configureParsecEcho, restartParsecProcess } from './parsecEcho'
import { createParsecEchoHandler } from './parsecEchoIpc'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

protocol.registerSchemesAsPrivileged([{ scheme: 'lira-board-font', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

// Select the profile before Chromium sessions, logging or the instance lock use it.
const defaultUserData = app.getPath('userData')
const appInstance = resolveAppInstance({ defaultUserData, isPackaged: app.isPackaged,
  argv: process.argv, instanceEnv: process.env.INSTANCE })
const { instanceId, isMultiInstance } = appInstance
if (appInstance.userData !== defaultUserData) {
  fs.mkdirSync(appInstance.userData, { recursive: true })
  app.setPath('userData', appInstance.userData)
  app.setPath('sessionData', appInstance.userData)
}

// Configure Chromium switches at startup before any app events or window creation:
// Prevent AMD GPU DirectComposition video overlay driver conflict on Windows
app.commandLine.appendSwitch('disable-direct-composition-video-overlays')

// Enable full GPU hardware video acceleration
app.commandLine.appendSwitch('ignore-gpu-blocklist')
app.commandLine.appendSwitch('enable-gpu-rasterization')
app.commandLine.appendSwitch('enable-accelerated-video-decode')
app.commandLine.appendSwitch('enable-accelerated-video-encode')
app.commandLine.appendSwitch('enable-accelerated-mjpeg-decode')
app.commandLine.appendSwitch('enable-zero-copy')
app.commandLine.appendSwitch('enable-native-gpu-memory-buffers')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('enable-webrtc-dscp')

// Explicitly disable Windows Graphics Capture (WGC) capturer flags to avoid the OS security yellow border:
// Screen capture uses DXGI Desktop Duplication (ScreenCapturerWinDirectx) with zero border and high performance.
// Keep WebRTC gain processing inside the app, without changing the OS input level.
const disabledFeatures = app.commandLine.getSwitchValue('disable-features')
app.commandLine.appendSwitch(
  'disable-features',
  [disabledFeatures, 'WebRtcAllowInputVolumeAdjustment',
    'WebRtcAllowWgcScreenCapturer,WebRtcAllowWgcWindowCapturer,WebRtcAllowWgcDesktopCapturer,WebRtcWgcRequireBorder']
    .filter(Boolean).join(',')
)
app.commandLine.appendSwitch(
  'enable-features',
  'PlatformHEVCDecoderSupport,CanvasOopRasterization,WebRtcHWEncoding,WebRtcHWDecoding,ZeroCopy,WebRtcPacerSmoothing,WebRtcDscpSupport'
)

let mainWindow: BrowserWindow | null = null
const RECOVERY_DISPLAY_MEDIA_TTL_MS = 15_000
const nativeLives = new Map<string, { capture?: ReturnType<typeof launchGStreamer>; sourceId?: string }>()
let authorizedRecoverySource: { sourceId: string; expiresAt: number } | null = null

function stopNativeLive(id: string) {
  const entry = nativeLives.get(id)
  nativeLives.delete(id)
  if (entry?.sourceId && authorizedRecoverySource?.sourceId === entry.sourceId) {
    authorizedRecoverySource = { sourceId: entry.sourceId, expiresAt: Date.now() + RECOVERY_DISPLAY_MEDIA_TTL_MS }
  }
  entry?.capture?.stop()
}

function stopAllNativeLives() {
  for (const id of nativeLives.keys()) stopNativeLive(id)
}

let gstreamerWarmupTimer: ReturnType<typeof setTimeout> | null = null
let gstreamerWarmup: ReturnType<typeof warmupGStreamerRegistry> | null = null

function scheduleGStreamerWarmup() {
  if (process.platform !== 'win32' || process.env.LIRA_DISABLE_GSTREAMER_WARMUP === '1') return
  const root = findGStreamerRuntime(app.isPackaged, process.resourcesPath, app.getAppPath?.())
  if (!root) return
  if (gstreamerWarmupTimer) clearTimeout(gstreamerWarmupTimer)
  gstreamerWarmupTimer = setTimeout(() => {
    gstreamerWarmupTimer = null
    const registry = path.join(app.getPath('userData'), 'gstreamer-registry.bin')
    const handle = warmupGStreamerRegistry(root, registry)
    gstreamerWarmup = handle
    void handle.promise.finally(() => {
      if (gstreamerWarmup === handle) gstreamerWarmup = null
    })
  }, 2_500)
  gstreamerWarmupTimer.unref?.()
}

function stopGStreamerWarmup() {
  if (gstreamerWarmupTimer) {
    clearTimeout(gstreamerWarmupTimer)
    gstreamerWarmupTimer = null
  }
  gstreamerWarmup?.stop()
  gstreamerWarmup = null
}
const isStartupUpdateMode = isStartupUpdateArgv(process.argv) && !isMultiInstance && !isPostUpdateArgv(process.argv)
let startupUpdateActive = isStartupUpdateMode
let startupUserLaunchRequested = false
let wakeStartupWait: (() => void) | null = null

// If Lira opens during an update or restoration, let the applier finish first.
// A manual launch asks it to reopen the app after the file swap.
if (!isMultiInstance && app.isPackaged && process.platform === 'win32') {
  if (checkAndSignalActiveApplier(getInstallDirFromExecPath(process.execPath), { requestLaunchAfter: !isStartupUpdateMode })) {
    app.exit(0)
  }
}

setupSpaceInviteHandling(app, ipcMain, () => mainWindow, process.argv)
// Each profile gets one process, including the second profile used by electron:dual.
// Exit duplicates before sessions and background services can contend for its cache.
if (!setupSingleInstanceLock({
  requestLock: () => app.requestSingleInstanceLock(),
  quit: () => app.exit(0),
  onSecondInstance: cb => app.on('second-instance', (_event, argv) => {
    if (startupUpdateActive && !isStartupUpdateArgv(argv || [])) {
      startupUserLaunchRequested = true
      wakeStartupWait?.()
    }
    cb()
  }),
  getWindows: () => mainWindow ? [mainWindow] : [],
})) app.exit(0)

function queryBrowserWindows(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 5000 }, (error, stdout) => error ? reject(error) : resolve(stdout))
  })
}
const spotifyWindowHost = new SpotifyWindowHost({
  createWindow: () => {
    let icon: Electron.NativeImage | undefined
    try {
      const iconPath = resolveSpotifyDjIconPath(app.getAppPath(), app.isPackaged, process.resourcesPath)
      icon = nativeImage.createFromPath(iconPath)
    } catch {}
    const window = new BrowserWindow({ width: 1000, height: 800, minWidth: 600, minHeight: 450,
      title: 'Spotify — Lira DJ', show: false, backgroundColor: "#121212",
      ...(icon && !icon.isEmpty() ? { icon } : {}),
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
    window.setMenu(null)
    return window
  },
  createTray: (restore, close) => {
    const iconPath = resolveSpotifyDjIconPath(app.getAppPath(), app.isPackaged, process.resourcesPath)
    const tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }))
    tray.setToolTip('Spotify — Lira DJ')
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir Spotify', click: restore },
      { type: 'separator' },
      { label: 'Fechar Spotify', click: close },
    ]))
    tray.on('click', restore)
    tray.on('double-click', restore)
    return tray
  },
  closeBrowser: closeDedicatedSpotifyBrowser,
  closeUnattachedBrowser: async () => {
    const browser = await querySpotifyBrowserProcess(path.join(app.getPath('userData'), 'spotify-browser'))
    if (browser?.remoteDebugging) await closeDedicatedSpotifyBrowser(browser)
  },
  bridge: new SpotifyNativeWindowBridge(queryBrowserWindows, process.pid),
  reportError: error => console.error('[Spotify window]', error),
})
function closeDedicatedSpotifyBrowser(browser: { processId: number }) {
  return closeSpotifyPlayerBrowser(browser, {
    getProcess: () => querySpotifyBrowserProcess(path.join(app.getPath('userData'), 'spotify-browser')),
    closeBrowser: closeSpotifyControlledBrowser,
    stopCapture: () => spotifyTabAudio.stop(),
    stopMonitoring: () => spotifyPlayer.close(),
    notifyClosed: () => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('spotify:player-closed') },
  })
}
function closeSpotifyControlledBrowser() {
  return closeSpotifyDebugBrowser({
    readPortFile: () => fs.promises.readFile(path.join(app.getPath('userData'), 'spotify-browser', 'DevToolsActivePort'), 'utf8'),
    json: playbackJson, connect: connectPlayback,
  })
}
function launchSpotifyBrowser(exe: string, args: string[]) {
  if (process.platform !== 'win32') throw new Error('O Spotify no navegador está disponível no Windows.')
  fs.mkdirSync(path.join(app.getPath('userData'), 'spotify-browser'), { recursive: true })
  return spawn(exe, args, { stdio: 'ignore', windowsHide: false })
}
const spotifyPlayer = new SpotifyBrowserController({
  get profile() { return path.join(app.getPath('userData'), 'spotify-browser') },
  findBrowser: () => findSpotifyBrowser(process.env, fs.existsSync),
  launch: launchSpotifyBrowser,
  getWindow: profile => querySpotifyBrowserWindow(profile, undefined, spotifyWindowHost.browser),
  prepare: url => prepareSpotifyBrowser(url, {
    readPortFile: () => fs.promises.readFile(path.join(app.getPath('userData'), 'spotify-browser', 'DevToolsActivePort'), 'utf8'),
    json: playbackJson,
    connect: connectPlayback,
  }),
  attach: (browser, options) => spotifyWindowHost.attach(browser, options),
  focus: async handle => {
    if (spotifyWindowHost.show()) return
    if (!/^[1-9][0-9]*$/.test(handle)) throw new Error('Janela do Spotify inválida.')
    await queryBrowserWindows(`
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class LiraSpotifyBrowserFocus { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int command); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd); }'
[LiraSpotifyBrowserFocus]::ShowWindow([IntPtr]::new([long]${handle}), 9) | Out-Null
[LiraSpotifyBrowserFocus]::SetForegroundWindow([IntPtr]::new([long]${handle})) | Out-Null`)
  },
  onClosed: () => {
    void spotifyWindowHost.dispose().catch(error => console.error('[Spotify window]', error))
    void spotifyTabAudio.stop()
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('spotify:player-closed')
  },
})
let trayManager: TrayManager | null = null
let processAudioCapture: ReturnType<typeof spawn> | null = null
let processAudioCaptureGeneration = 0
let processAudioCaptureSourceId: string | null = null
let processAudioCaptureBytes = 0
let processAudioCaptureChunks = 0
let processAudioCaptureStatsTimer: ReturnType<typeof setInterval> | null = null

let pendingScreenCapture: { sourceId: string | null; sourceName?: string | null; withAudio: boolean; captureMethod: string } | null = null
let lastSelectedSourceId: string | null = null
let lastSelectedSourceName: string | null = null
let lastSelectedSourceTime = 0

const CURRENT_VERSION = app.getVersion() || '1.0.0'
const MAIN_SESSION = `electron-${process.pid}`

type ProcessAudioCaptureResult = { ok: true } | { ok: false; error: string }
type ProcessAudioCaptureInfo = {
  supported: boolean
  osRelease: string
  helperPath: string
  helperExists: boolean
  error?: string
}

function writeMainDiagnostic(cat: string, event: string, data?: Record<string, unknown>) {
  const entry = {
    t: new Date().toISOString(),
    session: MAIN_SESSION,
    cat,
    event,
    ...(data ? { data } : {}),
  }
  try {
    appTrail.add(entry)
    console.info(`[diag:${cat}] ${event}`, data ?? '')
    const dir = getLogsDirectory()
    const day = new Date().toISOString().slice(0, 10)
    const filePath = path.join(dir, `call-debug-${day}.log`)
    rotateDiagLog(filePath)
    fs.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, 'utf-8')
  } catch (error) {
    console.warn('[DiagLog] native audio append failed:', error)
  }
}

function writeMainAudioDiagnostic(event: string, data?: Record<string, unknown>) {
  writeMainDiagnostic('screenshare-native', event, data)
}

function emitProcessAudioStatus(status: 'started' | 'stopped' | 'error', detail?: string) {
  writeMainAudioDiagnostic(`status-${status}`, detail ? { detail } : undefined)
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('process-audio-status', { status, detail })
  }
}

function getProcessAudioHelperPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'native', 'process-audio-capture.exe')
  }
  return path.join(__dirname, '..', 'native', 'bin', 'process-audio-capture.exe')
}

function getProcessAudioCaptureInfo(): ProcessAudioCaptureInfo {
  const helperPath = getProcessAudioHelperPath()
  const helperExists = fs.existsSync(helperPath)
  const error = !helperExists ? 'O capturador nativo não foi encontrado.' : undefined
  return {
    supported: !error,
    osRelease: getOsRelease(),
    helperPath,
    helperExists,
    ...(error ? { error } : {}),
  }
}

function stopProcessAudioCapture() {
  processAudioCaptureGeneration++
  const child = processAudioCapture
  const sourceId = processAudioCaptureSourceId
  processAudioCapture = null
  processAudioCaptureSourceId = null
  if (processAudioCaptureStatsTimer) {
    clearInterval(processAudioCaptureStatsTimer)
    processAudioCaptureStatsTimer = null
  }
  if (!child || child.killed) return
  writeMainAudioDiagnostic('stop-request', {
    sourceId,
    helperPid: child.pid ?? null,
    bytes: processAudioCaptureBytes,
    chunks: processAudioCaptureChunks,
  })
  try {
    child.kill()
  } catch (error) {
    console.warn('[ProcessAudio] failed to stop helper:', error)
  }
}

async function resolveScreenAudioPoint(sourceId: string): Promise<Electron.Point | null> {
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false })
    const display = findCaptureDisplay(sourceId, sources, screen.getAllDisplays())
    return display ? getCaptureDisplayPoint(display, screen) : null
  } catch (err) {
    console.warn('[Electron] Could not resolve the audio capture monitor for', sourceId, err)
    return null
  }
}

async function startProcessAudioCapture(sourceId: string): Promise<ProcessAudioCaptureResult> {
  writeMainAudioDiagnostic('start-request', { sourceId, osRelease: getOsRelease(), helperPath: getProcessAudioHelperPath() })

  const isWindow = sourceId.startsWith('window:')
  const isScreen = sourceId.startsWith('screen:')
  if (!isWindow && !isScreen) {
    writeMainAudioDiagnostic('source-id-invalid', { sourceId })
    return { ok: false, error: 'Selecione uma janela ou tela para compartilhar o áudio isolado.' }
  }

  const helperPath = getProcessAudioHelperPath()
  if (!fs.existsSync(helperPath)) {
    writeMainAudioDiagnostic('helper-missing', { helperPath })
    return { ok: false, error: 'O capturador nativo não foi encontrado. Execute npm run electron:dev ou npm run build.' }
  }

  if (processAudioCapture && processAudioCaptureSourceId === sourceId && !processAudioCapture.killed) {
    writeMainAudioDiagnostic('already-running', { sourceId })
    return { ok: true }
  }
  stopProcessAudioCapture()
  const generation = processAudioCaptureGeneration

  const spawnArgs = ['--source-id', sourceId, '--exclude-process-tree', String(process.pid)]
  if (isScreen) {
    const point = await resolveScreenAudioPoint(sourceId)
    if (generation !== processAudioCaptureGeneration) return { ok: false, error: 'Captura de áudio cancelada.' }
    if (!point) {
      writeMainAudioDiagnostic('screen-monitor-unresolved', { sourceId })
      return { ok: false, error: 'Não foi possível identificar o monitor selecionado para capturar o áudio.' }
    }
    spawnArgs.push('--screen-point', String(point.x), String(point.y))
    writeMainAudioDiagnostic('screen-monitor-point', { sourceId, point })
  }

  return new Promise<ProcessAudioCaptureResult>((resolve) => {
    let settled = false
    let startupTimeout: ReturnType<typeof setTimeout> | null = null
    const finish = (result: ProcessAudioCaptureResult) => {
      if (settled) return
      settled = true
      if (startupTimeout) clearTimeout(startupTimeout)
      resolve(result)
    }

    try {
      const child = spawn(helperPath, spawnArgs, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
      processAudioCapture = child
      processAudioCaptureSourceId = sourceId
      processAudioCaptureBytes = 0
      processAudioCaptureChunks = 0
      writeMainAudioDiagnostic('helper-spawned', { sourceId, pid: child.pid ?? null, args: spawnArgs })

      if (processAudioCaptureStatsTimer) clearInterval(processAudioCaptureStatsTimer)
      processAudioCaptureStatsTimer = setInterval(() => {
        writeMainAudioDiagnostic('pcm-forward-stats', {
          sourceId,
          helperPid: child.pid ?? null,
          bytes: processAudioCaptureBytes,
          chunks: processAudioCaptureChunks,
        })
      }, 2000)

      let stderrBuffer = ''
      child.stdout?.on('data', (data: Buffer) => {
        if (processAudioCapture !== child) return
        processAudioCaptureBytes += data.byteLength
        processAudioCaptureChunks++
        if (!settled) {
          writeMainAudioDiagnostic('helper-ready-by-data', { sourceId, bytes: data.byteLength })
          emitProcessAudioStatus('started')
          finish({ ok: true })
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('process-audio-data', data)
        }
      })
      child.stderr?.on('data', (data: Buffer) => {
        if (processAudioCapture !== child) return
        const text = data.toString('utf8')
        const detail = text.trim()
        if (!detail) return
        writeMainAudioDiagnostic('helper-stderr', { sourceId, detail: detail.slice(0, 2000) })
        if (settled) return
        stderrBuffer = (stderrBuffer + text).slice(-4096)
        if (stderrBuffer.includes('READY')) {
          emitProcessAudioStatus('started')
          finish({ ok: true })
          return
        }
        console.warn('[ProcessAudio]', detail)
      })
      child.once('error', (error) => {
        writeMainAudioDiagnostic('helper-error', { sourceId, error: error.message })
        if (processAudioCapture === child) {
          stopProcessAudioCapture()
          emitProcessAudioStatus('error', error.message)
        }
        finish({ ok: false, error: error.message })
      })
      child.once('exit', (code, signal) => {
        if (processAudioCapture !== child) {
          finish({ ok: false, error: 'Captura de áudio cancelada.' })
          return
        }
        writeMainAudioDiagnostic('helper-exit', { sourceId, code, signal, bytes: processAudioCaptureBytes, chunks: processAudioCaptureChunks })
        stopProcessAudioCapture()
        const detail = `O capturador de áudio foi encerrado inesperadamente (${code ?? signal ?? 'desconhecido'}).`
        emitProcessAudioStatus('error', detail)
        finish({ ok: false, error: detail })
      })

      startupTimeout = setTimeout(() => {
        writeMainAudioDiagnostic('helper-start-timeout', { sourceId })
        if (processAudioCapture === child) stopProcessAudioCapture()
        finish({ ok: false, error: 'O capturador de áudio não respondeu a tempo.' })
      }, 5_000)
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      finish({ ok: false, error: detail })
    }
  })
}

function mainReportContext(): Record<string, unknown> {
  return buildMainContext({
    version: CURRENT_VERSION,
    packaged: app.isPackaged,
    instance: instanceId,
    versions: process.versions,
    platform: process.platform,
    arch: process.arch,
    osRelease: getOsRelease(),
    locale: app.isReady() ? app.getLocale() : undefined,
    uptimeSec: process.uptime(),
    memory: process.memoryUsage(),
    windows: BrowserWindow.getAllWindows(),
    extra: {
      screenShareHelper: processAudioCapture ? 'running' : 'idle',
      pendingScreenCapture: !!pendingScreenCapture,
    },
  })
}

const mainReporter = createErrorReporter({
  source: 'main',
  session: MAIN_SESSION,
  context: mainReportContext,
  breadcrumbs: () => appTrail.list(),
  stats: () => appTrail.stats(),
})

const symbolicator = createSymbolicator({
  loadMap: (file) => {
    const mapPath = path.join(app.getAppPath(), `${file}.map`)
    if (!fs.existsSync(mapPath)) return null
    const map = JSON.parse(fs.readFileSync(mapPath, 'utf-8'))
    return { sources: map.sources, names: map.names, mappings: map.mappings, sourceRoot: map.sourceRoot }
  },
})
let forgetMapsTimer: ReturnType<typeof setTimeout> | null = null

function translateReport(report: ErrorReport) {
  symbolicator.report(report)
  if (forgetMapsTimer) clearTimeout(forgetMapsTimer)
  forgetMapsTimer = setTimeout(() => symbolicator.forget(), 120000)
  forgetMapsTimer.unref()
}

function logSessionStart() {
  console.info('[Session] started', {
    session: MAIN_SESSION,
    ...(mainReportContext().app as Record<string, unknown>),
    logs: getLogsDirectory(),
  })
  app
    .getGPUInfo('complete')
    .then((info) => console.info('[Session] gpu', summarizeGpu(info, app.getGPUFeatureStatus())))
    .catch((error) => console.warn('[Session] could not read the GPU info:', error))
}

function logProcessGone(
  kind: 'renderer' | 'child',
  details: { type?: string; reason?: string; exitCode?: number; name?: string; serviceName?: string }
) {
  const gone = describeProcessGone(kind, details)
  if (gone.level === 'error') {
    logErrorWith(console, { kind: 'process-gone', severity: gone.severity, data: gone.data }, `[Electron] ${gone.message}`)
  } else if (gone.level === 'warn') {
    console.warn(`[Electron] ${gone.message}`)
  } else {
    console.info(`[Electron] ${gone.message}`)
  }
}

function watchWindow(win: BrowserWindow) {
  const id = win.id
  writeMainDiagnostic('main', 'window-created', { id })
  win.on('unresponsive', () => {
    logErrorWith(console, { kind: 'unresponsive', data: { id } }, '[Electron] Window is not responding')
  })
  win.on('responsive', () => writeMainDiagnostic('main', 'window-responsive', { id }))
  win.on('show', () => writeMainDiagnostic('main', 'window-show', { id }))
  win.on('hide', () => writeMainDiagnostic('main', 'window-hide', { id }))
  win.on('minimize', () => writeMainDiagnostic('main', 'window-minimize', { id }))
  win.on('restore', () => writeMainDiagnostic('main', 'window-restore', { id }))
  win.on('closed', () => writeMainDiagnostic('main', 'window-closed', { id }))
  win.webContents.on('did-finish-load', () => writeMainDiagnostic('main', 'window-loaded', { id }))

  const tellVisibility = () => {
    if (win.isDestroyed()) return
    win.webContents.send('window-visibility', { visible: win.isVisible() && !win.isMinimized() })
  }
  win.on('show', tellVisibility)
  win.on('hide', tellVisibility)
  win.on('minimize', tellVisibility)
  win.on('restore', tellVisibility)
}

const appLog = createLogWriter({
  dir: () => getLogsDirectory(),
  session: MAIN_SESSION,
  reporter: mainReporter,
  trail: appTrail,
  symbolicate: translateReport,
  onFailure: (error) => process.stderr.write(`[Log] could not write log file: ${String(error)}
`),
})
setInterval(() => appLog.flushReports(), 15000).unref()
app.on('will-quit', () => appLog.flushReports())
guardIpcMain(ipcMain, {
  onError: (channel, error, ms) =>
    logErrorWith(console, { kind: 'ipc', data: { channel, ms } }, `[IPC] ${channel} failed:`, error),
  onSlow: (channel, ms) => writeMainDiagnostic('ipc', 'blocked-main', { channel, ms }),
})

function isNativeLiveOwner(event: Electron.IpcMainInvokeEvent) {
  return event.sender === mainWindow?.webContents && event.senderFrame === event.sender.mainFrame
}

ipcMain.handle('gstreamer-start', async (event, id: unknown, request: unknown) => {
  if (!isNativeLiveOwner(event) || typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id)) return false
  const root = findGStreamerRuntime(app.isPackaged, process.resourcesPath, app.getAppPath?.())
  const capture = request as Partial<import('../src/media/gstreamerProtocol').GStreamerCapture> | null
  if (!root || typeof capture?.sourceId !== 'string' || !/^(screen|window):[\d-]{1,20}:\d+$/.test(capture.sourceId) ||
      (capture.fps !== 30 && capture.fps !== 60)) return false
  const width = capture.height === 1080 ? 1920 : capture.height === 720 ? 1280 : capture.height === 480 ? 854 : 0
  if (!width || capture.width !== width) return false
  // Keep the active capture alive while a replacement proves it can deliver video.
  if (nativeLives.has(id) || nativeLives.size >= 2) return false
  const pending: { capture?: ReturnType<typeof launchGStreamer>; sourceId?: string } = { sourceId: capture.sourceId }
  nativeLives.set(id, pending)
  try {
    const sources = await desktopCapturer.getSources({
      types: [capture.sourceId.startsWith('window:') ? 'window' : 'screen'],
      thumbnailSize: { width: 0, height: 0 },
    })
    if (nativeLives.get(id) !== pending) return false
    const displays = screen.getAllDisplays()
    let source = resolveGStreamerSource(capture.sourceId, sources, displays)
    if (source && 'displayId' in source) {
      const displayId = source.displayId
      const display = displays.find(display => display.id === displayId)!
      const point = getCaptureDisplayPoint(display, screen)
      const monitorHandle = point ? await getGStreamerMonitorHandle(getProcessAudioHelperPath(), point) : null
      if (nativeLives.get(id) !== pending) return false
      source = monitorHandle ? { monitorHandle } : null
    }
    if (!source) {
      writeMainDiagnostic('screenshare', 'gstreamer-source-unavailable', { sourceId: capture.sourceId })
      stopNativeLive(id)
      return false
    }
    authorizedRecoverySource = { sourceId: capture.sourceId, expiresAt: Infinity }
    const handle = launchGStreamer(root, path.join(app.getPath('userData'), 'gstreamer-registry.bin'), source,
      { width, height: capture.height!, fps: capture.fps }, signal => {
        if (nativeLives.get(id) !== pending || event.sender.isDestroyed()) return
        if (signal === null) stopNativeLive(id)
        event.sender.send('gstreamer-signal', id, signal)
      }, error => writeMainDiagnostic('screenshare', 'gstreamer-unavailable', { sourceId: capture.sourceId, error }))
    pending.capture = handle
    const ready = await handle.ready
    if (nativeLives.get(id) !== pending) return false
    if (!ready) stopNativeLive(id)
    return ready
  } catch (error) {
    if (nativeLives.get(id) === pending) stopNativeLive(id)
    writeMainDiagnostic('screenshare', 'gstreamer-unavailable', { sourceId: capture.sourceId, error: String(error) })
    return false
  }
})
ipcMain.handle('gstreamer-signal', (event, id: unknown, input: unknown) => {
  if (!isNativeLiveOwner(event) || typeof id !== 'string') return false
  const capture = nativeLives.get(id)?.capture
  if (!capture) return false
  const signal = gstreamerSignalSchema.safeParse(input)
  return signal.success && capture.signal(signal.data)
})
ipcMain.handle('gstreamer-stop', (event, id: unknown) => {
  if (isNativeLiveOwner(event) && typeof id === 'string') stopNativeLive(id)
})

if (!isStartupUpdateMode) {
  app.whenReady().then(logSessionStart)
}
installConsoleCapture(console as any, appLog, 'main')
installProcessErrorCapture(process, appLog, 'main')
const startupStep = createStartupTimer({ log: (line) => console.log(line) })
let startupProfiled = false
app.on('child-process-gone', (_event, details) => {
  logProcessGone('child', details)
})

if (isMultiInstance) {
  console.log(`[Electron] Modo multi-instância ativo (Instância ${instanceId}). UserData isolado em: ${app.getPath('userData')}`)
}

registerSpaceInviteProtocol(app, { isMultiInstance })

const appDocumentUrl = process.env.VITE_DEV_SERVER_URL || pathToFileURL(path.join(__dirname, '../dist/index.html')).href

function isTrustedAppFrame(event: Pick<IpcMainInvokeEvent, 'sender' | 'senderFrame'>): boolean {
  const contents = mainWindow?.webContents
  const frame = event.senderFrame
  return !!contents && !!frame && event.sender === contents && frame === contents.mainFrame &&
    isAppDocument(frame.url, appDocumentUrl)
}

function createWindow() {
  const instNum = parseInt(instanceId, 10) || 1
  const xOffset = isMultiInstance && instNum > 1 ? 40 + (instNum - 1) * 70 : undefined
  const yOffset = isMultiInstance && instNum > 1 ? 40 + (instNum - 1) * 60 : undefined

  mainWindow = new BrowserWindow({
    show: !process.argv.includes('--hidden'),
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    ...(xOffset !== undefined ? { x: xOffset } : {}),
    ...(yOffset !== undefined ? { y: yOffset } : {}),
    title: appInstance.title,
    backgroundColor: '#100c18',
    icon: runtimeAssetPath(app.getAppPath(), app.isPackaged, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: true,
      devTools: !app.isPackaged,
      backgroundThrottling: false,
    },
    autoHideMenuBar: true,
  })

  trayManager = new TrayManager(instanceId, isMultiInstance, appInstance.title)
  trayManager.init(mainWindow)
  spotifyWindowHost.bindOwner(mainWindow, () => { spotifyLogin.cancel(); spotifyPlayer.close() })
  watchWindow(mainWindow)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const external = externalWebUrl(url)
    if (external) shell.openExternal(external).catch(() => {})
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppDocument(url, appDocumentUrl)) return
    event.preventDefault()
    const external = externalWebUrl(url)
    if (external) shell.openExternal(external).catch(() => {})
  })

  mainWindow.webContents.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
    if (isMainFrame && !isAppDocument(url, appDocumentUrl)) event.preventDefault()
  })

  const appPermissions = new Set(['media', 'notifications', 'display-capture', 'fullscreen', 'clipboard-sanitized-write'])
  session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) => {
    return !!contents && contents === mainWindow?.webContents && details.isMainFrame &&
      appPermissions.has(permission) && isAppDocument(details.requestingUrl, appDocumentUrl)
  })

  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(contents === mainWindow?.webContents && details.isMainFrame &&
      appPermissions.has(permission) && isAppDocument(details.requestingUrl, appDocumentUrl))
  })

  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    if (!request.frame || request.frame !== mainWindow?.webContents.mainFrame ||
        !isAppDocument(request.frame.url, appDocumentUrl)) {
      try { callback({}) } catch {}
      return
    }
    const now = Date.now()
    const requestedAudio = pendingScreenCapture?.withAudio ?? request.audioRequested
    const captureMethod = pendingScreenCapture?.captureMethod || 'auto'
    const wantedId = now - lastSelectedSourceTime < 30000 ? pendingScreenCapture?.sourceId || lastSelectedSourceId : null
    const recoveryAllowed = Boolean(
      wantedId &&
      typeof authorizedRecoverySource !== 'undefined' &&
      authorizedRecoverySource &&
      authorizedRecoverySource.sourceId === wantedId &&
      now <= authorizedRecoverySource.expiresAt
    )
    if (!request.userGesture && !recoveryAllowed) {
      try { callback({}) } catch {}
      return
    }
    console.info(`[Electron] display capture method=${captureMethod}`)
    pendingScreenCapture = null
    if (!wantedId) {
      try { callback({}) } catch {}
      return
    }

    desktopCapturer
      .getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false })
      .then((sources) => {
        if (!sources || sources.length === 0) {
          try { callback({}) } catch {}
          return
        }
        const picked = sources.find((s) => s.id === wantedId)
        if (!picked) {
          try { callback({}) } catch {}
          return
        }

        if (requestedAudio) {
          console.info(
            '[Electron] System loopback skipped: it would include audio from applications other than the selected source.'
          )
        }

        if (typeof authorizedRecoverySource !== 'undefined') {
          authorizedRecoverySource = { sourceId: picked.id, expiresAt: Infinity }
        }
        try {
          callback({ video: picked })
        } catch (err) {
          console.warn('[Electron] display-media callback failed:', err)
        }
      })
      .catch((err) => {
        console.warn('[Electron] setDisplayMediaRequestHandler error:', err)
        try {
          callback({})
        } catch {}
      })
  })

  function refreshWindowDwmBorder(sourceId: string) {
    try {
      const helperPath = getProcessAudioHelperPath()
      if (fs.existsSync(helperPath)) {
        const child = spawn(helperPath, ['--refresh-window', sourceId], {
          windowsHide: true,
          stdio: 'ignore',
        })
        child.unref()
      }
    } catch (err) {
      console.warn('[Electron] Could not refresh window frame for', sourceId, err)
    }
  }

  ipcMain.handle('set-screen-source', (event, payload: { sourceId?: string | null; sourceName?: string | null; withAudio?: boolean; captureMethod?: string }) => {
    if (!isTrustedAppFrame(event)) return false
    lastSelectedSourceId = payload?.sourceId ?? null
    lastSelectedSourceName = payload?.sourceName ?? null
    lastSelectedSourceTime = Date.now()
    pendingScreenCapture = {
      sourceId: lastSelectedSourceId,
      sourceName: lastSelectedSourceName,
      withAudio: payload?.withAudio ?? true,
      captureMethod: payload?.captureMethod || 'auto',
    }
    writeMainAudioDiagnostic('capture-method-selected', { sourceId: lastSelectedSourceId, sourceName: lastSelectedSourceName, captureMethod: payload?.captureMethod || 'auto' })
    return true
  })

  ipcMain.handle('stop-screen-capture', () => {
    const prevSourceId = lastSelectedSourceId
    lastSelectedSourceId = null
    lastSelectedSourceName = null
    lastSelectedSourceTime = 0
    pendingScreenCapture = null
    authorizedRecoverySource = null
    writeMainAudioDiagnostic('screen-capture-stopped', { previousSourceId: prevSourceId })
    if (process.platform === 'win32' && prevSourceId && prevSourceId.startsWith('window:')) {
      refreshWindowDwmBorder(prevSourceId)
    }
    return true
  })

  ipcMain.handle('start-process-audio-capture', (_event, sourceId: string): Promise<ProcessAudioCaptureResult> => {
    return startProcessAudioCapture(sourceId)
  })
  ipcMain.handle('get-process-audio-capture-info', () => {
    const info = getProcessAudioCaptureInfo()
    writeMainAudioDiagnostic('capability-check', info)
    return info
  })
  ipcMain.handle('stop-process-audio-capture', () => {
    stopProcessAudioCapture()
    emitProcessAudioStatus('stopped')
    return true
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (!app.isPackaged && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) {
      mainWindow?.webContents.toggleDevTools()
    }
  })

  mainWindow.webContents.once('did-start-loading', () => startupStep('did-start-loading'))
  mainWindow.webContents.once('did-start-navigation', () => startupStep('did-start-navigation'))
  mainWindow.webContents.once('did-navigate', () => startupStep('did-navigate'))
  mainWindow.once('ready-to-show', () => startupStep('ready-to-show'))
  mainWindow.webContents.once('dom-ready', () => startupStep('dom-ready'))
  mainWindow.webContents.once('did-finish-load', () => startupStep('did-finish-load'))

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron] Failed to load ${validatedURL}: ${errorDescription} (${errorCode})`)
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    stopAllNativeLives()
    updateDownloadGate.resume()
    logProcessGone('renderer', details)
  })
  mainWindow.webContents.on('will-navigate', stopAllNativeLives)
  mainWindow.webContents.on('did-start-loading', () => {
    stopAllNativeLives()
    updateDownloadGate.resume()
  })
  mainWindow.webContents.once('destroyed', () => {
    stopAllNativeLives()
    updateDownloadGate.resume()
  })

  const loadApp = () => {
    if (process.env.VITE_DEV_SERVER_URL) {
      mainWindow?.loadURL(process.env.VITE_DEV_SERVER_URL)
    } else {
      mainWindow?.loadFile(path.join(__dirname, '../dist/index.html'))
    }
  }

  if (process.env.LIRA_PROFILE_STARTUP === '1' && !startupProfiled) {
    startupProfiled = true
    const contents = mainWindow.webContents
    contents.once('did-navigate', () => {
      startCpuProfile(contents.debugger)
        .then((stop) => {
          setTimeout(() => {
            stop()
              .then((lines) => lines.forEach((line) => console.log(line)))
              .catch((err) => console.warn('[Startup] profile failed:', err))
          }, 8000)
        })
        .catch((err) => console.warn('[Startup] could not start the profiler:', err))
    })
  }

  loadApp()
}

const GET_SOURCES_TIMEOUT_MS = 6000

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: any = null
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`[Electron] ${label} timed out after ${ms}ms`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  }) as Promise<T>
}

function toSourcePayload(source: any, withIcon: boolean) {
  return {
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail && !source.thumbnail.isEmpty() ? source.thumbnail.toDataURL() : '',
    appIcon: withIcon && source.appIcon && !source.appIcon.isEmpty() ? source.appIcon.toDataURL() : null,
  }
}

ipcMain.handle('get-sources', async () => {
  try {
    const sources = await withTimeout(
      desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 },
        fetchWindowIcons: false,
      }),
      GET_SOURCES_TIMEOUT_MS,
      'getSources(no-icons)'
    )
    const mapped = sources.map((s) => toSourcePayload(s, false))
    if (mapped.length <= 1) {
      try {
        const withIcons = await withTimeout(
          desktopCapturer.getSources({
            types: ['screen', 'window'],
            thumbnailSize: { width: 320, height: 180 },
            fetchWindowIcons: true,
          }),
          GET_SOURCES_TIMEOUT_MS,
          'getSources(with-icons)'
        )
        if (withIcons.length > mapped.length) {
          return withIcons.map((s) => toSourcePayload(s, true))
        }
      } catch (iconErr) {
        console.warn('[Electron] icon upgrade failed, keeping fast-path sources:', iconErr)
      }
    }
    return mapped
  } catch (err) {
    console.warn('[Electron] getSources fast path failed, trying fallback with icons:', err)
    try {
      const fallbackSources = await withTimeout(
        desktopCapturer.getSources({
          types: ['screen', 'window'],
          thumbnailSize: { width: 320, height: 180 },
          fetchWindowIcons: true,
        }),
        GET_SOURCES_TIMEOUT_MS,
        'getSources(fallback)'
      )
      return fallbackSources.map((s) => toSourcePayload(s, true))
    } catch (fallbackErr) {
      console.error('[Electron] desktopCapturer.getSources completely failed:', fallbackErr)
      return []
    }
  }
})

ipcMain.handle('set-fullscreen', (_event, flag: boolean) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setFullScreen(flag)
    return mainWindow.isFullScreen()
  }
  return false
})

ipcMain.handle('is-fullscreen', () => {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isFullScreen() : false
})

ipcMain.handle('check-update', async () => {
  const { assetSize: _size, assetDigest: _digest, ...info } = await checkWindowsUpdate()
  return info
})

type WindowsRelease = Awaited<ReturnType<typeof checkCachedUpdate>>
type VerifiedWindowsRelease = WindowsRelease & { signedRelease: Buffer; manifestHash: string }
const verifiedWindowsReleases = createVerifiedReleaseRegistry<VerifiedWindowsRelease>()

async function checkWindowsUpdate(timeout?: number): Promise<WindowsRelease> {
  const currentVersion = app.getVersion() || '1.0.0'
  const loggedPinnedFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    try {
      const response = await pinnedUpdateFetch(input, init)
      if (!response.ok) {
        console.warn(`[Updater] Update check returned HTTP ${response.status} (${url})`)
      }
      return response
    } catch (error) {
      console.warn(`[Updater] Update check request failed (${url}):`, error)
      throw error
    }
  }
  const cacheTimeoutMs = timeout ? Math.max(1, Math.floor(timeout / 2)) : undefined
  const githubTimeoutMs = timeout ? Math.max(1, timeout - Math.floor(timeout / 2)) : undefined
  const info = await checkCachedUpdate(currentVersion, 'windows', loggedPinnedFetch, {
    verifiedGitHubAsset: true, cacheTimeoutMs, githubTimeoutMs,
  })
  if (info.checkFailed) return info
  if (!info.hasUpdate) {
    if (!applyingUpdate && activeUpdateDownloads === 0) {
      verifiedWindowsReleases.clear()
    }
    return info
  }
  try {
    const { envelope, metadata } = await fetchWindowsUpdateMetadata({
      targetVersion: info.latestVersion, installedVersion: currentVersion, timeoutMs: timeout ?? 15_000, attempts: 1,
    })
    const release = { ...info, assetDigest: authenticateWindowsInstaller(metadata.Installer, info) }
    verifiedWindowsReleases.record({
      ...release,
      signedRelease: envelope,
      manifestHash: metadata.IncrementalManifestSha256,
    })
    return release
  } catch (error) {
    console.warn('[Updater] Could not authenticate the Windows release:', error)
    return { ...info, hasUpdate: false, downloadUrl: null, checkFailed: true }
  }
}

function matchesUpdateVersion(version: unknown): boolean {
  return verifiedWindowsReleases.matchesLatest(version)
}

async function matchesInstallerDigest(filePath: string, expected?: string): Promise<boolean> {
  if (!expected) return false
  try {
    if (!(await fs.promises.lstat(filePath)).isFile()) return false
    const hash = createHash('sha256')
    for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk)
    return hash.digest('hex') === expected
  } catch {
    return false
  }
}

let incrementalApplyFailedThisSession = false
let maintainingUpdateBackup = false
let applyingUpdate = false
let activeUpdateDownloads = 0
const updateDownloadGate = createUpdateDownloadGate({ defaultMaxPauseMs: 15_000 })

function installerDirectory(): string {
  const directory = path.join(app.getPath('userData'), 'update-installers')
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  return directory
}

function getInstallerPath(version?: string): string {
  const tempDir = installerDirectory()
  const cleanVer = (version || 'latest').replace(/^v/i, '').replace(/[^a-zA-Z0-9._-]/g, '')
  return path.join(tempDir, `Lira-Update-Setup-${cleanVer}.exe`)
}

function cleanupOldInstallers(currentInstallerPath?: string): void {
  try {
    const tempDir = installerDirectory()
    const files = fs.readdirSync(tempDir)
    for (const f of files) {
      if ((f.startsWith('Lira-Update-Setup') || f.startsWith('Lira.Setup')) && (f.endsWith('.exe') || f.endsWith('.tmp'))) {
        const fullPath = path.join(tempDir, f)
        if (!currentInstallerPath || fullPath !== currentInstallerPath) {
          try {
            fs.unlinkSync(fullPath)
            console.log('[Updater] Cleaned up older installer file:', fullPath)
          } catch {}
        }
      }
    }
  } catch (err) {
    console.warn('[Updater] Could not cleanup older installers:', err)
  }
}

function canUseIncrementalUpdater(): boolean {
  return (
    process.platform === 'win32' &&
    app.isPackaged &&
    !incrementalApplyFailedThisSession &&
    hasUpdaterScripts(process.resourcesPath)
  )
}

function getCurrentInstallDir(): string {
  return getInstallDirFromExecPath(process.execPath)
}

async function isIncrementalUpdateStaged(release: VerifiedWindowsRelease): Promise<boolean> {
  if (!canUseIncrementalUpdater()) return false
  const installDir = getCurrentInstallDir()
  const plan = await readStagedIncrementalPlan(
    getIncrementalStageDir(installDir),
    release.latestVersion,
    release.manifestHash,
    { installedVersion: app.getVersion() || '1.0.0' },
  )
  return !!plan && path.resolve(plan.InstallDir).toLowerCase() === path.resolve(installDir).toLowerCase()
}

async function checkIsUpdateDownloaded(targetVersion?: string): Promise<boolean> {
  const release = verifiedWindowsReleases.resolve(targetVersion)
  if (!release) return false
  return await isIncrementalUpdateStaged(release) ||
    await matchesInstallerDigest(getInstallerPath(release.latestVersion), release.assetDigest)
}

const downloadUpdateOnce = singleFlightDownload(async (downloadUrl: string, targetVersion?: string): Promise<boolean> => {
  const release = verifiedWindowsReleases.latest
  if (!release || downloadUrl !== release.downloadUrl || !matchesUpdateVersion(targetVersion)) return false

  const ver = release.latestVersion
  const installerPath = getInstallerPath(ver)
  const tempInstallerPath = `${installerPath}.tmp`

  verifiedWindowsReleases.keepOnlyLatest()
  cleanupOldInstallers(installerPath)

  const stagedIncremental = await isIncrementalUpdateStaged(release)
  if (stagedIncremental || await matchesInstallerDigest(installerPath, release.assetDigest)) {
    const existing = stagedIncremental
      ? getIncrementalStageDir(getCurrentInstallDir())
      : installerPath
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-download-progress', { percent: 100, downloaded: 1, total: 1 })
      mainWindow.webContents.send('update-download-complete', { installerPath: existing, version: ver })
    }
    return true
  }

  const sendDownloadProgress = createThrottledProgressEmitter((payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-download-progress', payload)
    }
  }, { minIntervalMs: 150 })

  if (canUseIncrementalUpdater()) {
    let incremental: IncrementalStageResult | null = null
    try {
      const installDir = getCurrentInstallDir()
      incremental = await prepareIncrementalUpdate({
        installDir,
        targetVersion: ver,
        installedVersion: app.getVersion() || '1.0.0',
        fullInstallerSize: release.assetSize,
        signedRelease: release.signedRelease,
        onProgress: sendDownloadProgress,
        pauseGate: updateDownloadGate,
      })
    } catch (incErr) {
      console.warn('[Updater] Incremental update threw unexpectedly, falling back to full installer:', incErr)
    }
    if (incremental?.ok) {
      console.log(
        `[Updater] Incremental update staged for v${incremental.plan.TargetVersion} ` +
        `(${(incremental.plan.Stats.DownloadBytes / 1048576).toFixed(2)} MB downloaded; ` +
        `reused ${incremental.plan.Stats.AsarBlocksReused} ASAR blocks, ${incremental.plan.Stats.ExternalFilesKept} external files).`,
      )
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update-download-progress', { percent: 100, downloaded: 1, total: 1 })
        mainWindow.webContents.send('update-download-complete', { installerPath: incremental.stageDir, version: ver })
      }
      return true
    }
    if (incremental && !incremental.fallbackToFull) {
      throw new Error(incremental.reason)
    }
    if (incremental) {
      console.info('[Updater] Incremental update unavailable, falling back to full installer:', incremental.reason)
    }
  }

    try {
      if (fs.existsSync(tempInstallerPath)) {
        try { fs.unlinkSync(tempInstallerPath) } catch {}
      }

      await downloadUpdateFile(downloadUrl, tempInstallerPath, sendDownloadProgress, {
        expectedSize: release.assetSize,
        pauseGate: updateDownloadGate,
        allowUrl: allowWindowsReleaseUrl,
      })
      if (!await matchesInstallerDigest(tempInstallerPath, release.assetDigest)) throw new Error('Installer SHA-256 mismatch')

      if (fs.existsSync(installerPath)) {
        try { fs.unlinkSync(installerPath) } catch {}
      }
      fs.renameSync(tempInstallerPath, installerPath)
      if (process.platform === 'win32' && app.isPackaged) {
        fs.promises.rm(getIncrementalStageDir(getCurrentInstallDir()), { recursive: true, force: true }).catch(() => {})
      }

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update-download-progress', { percent: 100, downloaded: 1, total: 1 })
        mainWindow.webContents.send('update-download-complete', { installerPath, version: ver })
      }
      return true
    } catch (err) {
      console.error('[Updater] Error during background download:', err)
      try {
        if (fs.existsSync(tempInstallerPath)) fs.unlinkSync(tempInstallerPath)
      } catch {}
      throw new Error(updateDownloadErrorMessage(err))
    }
})

async function performDownloadUpdate(downloadUrl: string, targetVersion?: string): Promise<boolean> {
  if (maintainingUpdateBackup) return false
  activeUpdateDownloads++
  try {
    return await downloadUpdateOnce(downloadUrl, targetVersion)
  } finally {
    activeUpdateDownloads--
  }
}

function exitForUpdate() {
  setTimeout(() => {
    stopGStreamerWarmup()
    stopAllNativeLives()
    stopProcessAudioCapture()
    if (trayManager) {
      trayManager.setQuitting(true)
      trayManager.destroy()
      trayManager = null
    }
    appLog.flushReports()
    app.exit(0)
  }, 150)
}

async function performApplyUpdate(targetVersion?: string): Promise<boolean> {
  const release = verifiedWindowsReleases.resolve(targetVersion)
  if (!release || maintainingUpdateBackup || applyingUpdate) return false
  targetVersion = release.latestVersion
  updateDownloadGate.resume()
  applyingUpdate = true
  try {
    if (canUseIncrementalUpdater()) {
      const installDir = getCurrentInstallDir()
      const stageDir = getIncrementalStageDir(installDir)
      const stagedPlan = await readStagedIncrementalPlan(
        stageDir,
        targetVersion,
        release.manifestHash,
        { installedVersion: app.getVersion() || '1.0.0' },
      )
      if (stagedPlan && path.resolve(stagedPlan.InstallDir).toLowerCase() === path.resolve(installDir).toLowerCase()) {
        console.log('[Updater] Applying staged incremental update for v' + stagedPlan.TargetVersion)
        const launched = await launchIncrementalApplier({
          installDir,
          userDataDir: defaultUserData,
          resourcesPath: process.resourcesPath,
          stageDir,
          targetVersion: stagedPlan.TargetVersion,
          expectedManifestHash: release.manifestHash,
          waitPid: process.pid,
          launchAfter: true,
          silentBoot: false,
          forceKill: true,
        })
        if (launched) {
          console.log('[Updater] Incremental applier launched; exiting cleanly so files can be swapped atomically.')
          exitForUpdate()
          return true
        }
        incrementalApplyFailedThisSession = true
        fs.promises.rm(stageDir, { recursive: true, force: true }).catch(() => {})
        console.warn('[Updater] Could not launch incremental applier; falling back to full installer if present.')
      } else {
        fs.promises.rm(stageDir, { recursive: true, force: true }).catch(() => {})
      }
    }

    const installerPath = getInstallerPath(targetVersion)
    if (!await matchesInstallerDigest(installerPath, release.assetDigest)) {
      console.warn('[Updater] Installer failed integrity verification.')
      return false
    }

    try {
      const stats = fs.statSync(installerPath)
      if (!stats.isFile() || stats.size < 5 * 1024 * 1024) {
        console.warn('[Updater] Installer file is incomplete or too small:', stats.size)
        return false
      }
    } catch (e) {
      console.warn('[Updater] Could not verify installer stats:', e)
      return false
    }

    const appExePath = process.execPath
    const isWindows = process.platform === 'win32'
    console.log('[Updater] Applying update. Installer:', installerPath, 'Current App:', appExePath)

    let launched = false

    if (isWindows) {
      // 1. Descomprime o executável do instalador no NTFS caso a partição esteja compactada.
      // Em discos SSD onde o usuário ativou "Compactar este disco para economizar espaço",
      // os arquivos em %TEMP% recebem o atributo FILE_ATTRIBUTE_COMPRESSED.
      // Isso causa falhas de integridade (CRC) no NSIS e erros de mapeamento de memória/descompactação,
      // fazendo o instalador fechar sem concluir. O compact.exe /U remove a compressão nativamente.
      try {
        console.log('[Updater] Ensuring installer binary is uncompressed on NTFS:', installerPath)
        execFileSync('compact.exe', ['/U', '/F', installerPath], { windowsHide: true, stdio: 'ignore' })
        execFileSync('compact.exe', ['/U', '/EXE', installerPath], { windowsHide: true, stdio: 'ignore' })
      } catch (compactErr) {
        console.warn('[Updater] compact.exe uncompress warning (non-fatal):', compactErr)
      }

      // 2. Verifica espaço livre em disco no diretório temporário para alertar se estiver crítico
      try {
        const tempStats = fs.statfsSync(path.dirname(installerPath))
        const freeBytes = tempStats.bavail * tempStats.bsize
        console.log('[Updater] Available disk space in temp directory:', Math.round(freeBytes / 1024 / 1024), 'MB')
        if (freeBytes < 350 * 1024 * 1024) {
          console.warn('[Updater] Disk space is critically low (< 350MB). NSIS extraction may fail.')
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-error', {
              message: 'Espaço em disco insuficiente no disco C: para instalar a atualização. Libere pelo menos 500 MB e tente novamente.',
            })
          }
          return false
        }
      } catch (statfsErr) {
        console.warn('[Updater] statfs check warning:', statfsErr)
      }

      // Método 1 (Principal): explorer.exe executa o instalador pelo Shell do Windows (Explorer),
      // exatamente equivalente a o usuário dar duplo clique no arquivo, desacoplado de qualquer árvore ou Job Object do Lira.
      try {
        console.log('[Updater] Launching installer via explorer.exe:', installerPath)
        const explorerProc = spawn('explorer.exe', [installerPath], {
          detached: true,
          stdio: 'ignore',
        })
        explorerProc.unref()
        launched = true
        console.log('[Updater] Successfully dispatched installer via explorer.exe')
      } catch (err) {
        console.warn('[Updater] explorer.exe spawn exception:', err)
      }

      // Método 2 (Fallback): shell.openPath usa a API nativa ShellExecuteEx do Windows Shell.
      if (!launched) {
        try {
          console.log('[Updater] Fallback: Launching installer via shell.openPath:', installerPath)
          const openErr = await shell.openPath(installerPath)
          if (!openErr) {
            launched = true
            console.log('[Updater] Successfully launched installer via shell.openPath')
          } else {
            console.warn('[Updater] shell.openPath returned an error:', openErr)
          }
        } catch (err) {
          console.warn('[Updater] shell.openPath exception:', err)
        }
      }

      // Método 3 (Fallback): PowerShell Start-Process (também invoca ShellExecuteEx com suporte completo a UAC)
      if (!launched) {
        try {
          console.log('[Updater] Fallback: Launching installer via PowerShell Start-Process...')
          const pathB64 = Buffer.from(installerPath, 'utf16le').toString('base64')
          const psCommand = `Start-Process -FilePath ([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${pathB64}'))`
          await new Promise<void>((resolve, reject) => {
            const ps = spawn('powershell.exe', [
              '-NoProfile',
              '-NonInteractive',
              '-WindowStyle', 'Hidden',
              '-Command',
              psCommand,
            ], {
              detached: true,
              stdio: 'ignore',
              windowsHide: true,
            })
            ps.on('error', reject)
            ps.on('close', (code) => {
              if (code === 0) resolve()
              else reject(new Error(`PowerShell Start-Process exited with code ${code}`))
            })
          })
          launched = true
          console.log('[Updater] Successfully launched installer via PowerShell Start-Process')
        } catch (err) {
          console.warn('[Updater] PowerShell fallback failed:', err)
        }
      }

      // Método 4 (Fallback): cmd.exe start
      if (!launched) {
        try {
          console.log('[Updater] Fallback: Launching installer via cmd start...')
          const cmd = spawn('cmd.exe', ['/c', 'start', '""', installerPath], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          })
          cmd.on('error', (err) => console.warn('[Updater] cmd start spawn error:', err))
          cmd.unref()
          launched = true
          console.log('[Updater] Dispatched installer via cmd start')
        } catch (err) {
          console.warn('[Updater] cmd fallback failed:', err)
        }
      }

      // Método 5 (Último recurso): spawn direto
      if (!launched) {
        try {
          console.log('[Updater] Fallback: Direct spawn...')
          const child = spawn(installerPath, [], {
            detached: true,
            stdio: 'ignore',
          })
          child.on('error', (err) => console.warn('[Updater] Direct spawn error:', err))
          child.unref()
          launched = true
          console.log('[Updater] Spawned installer process detached:', installerPath)
        } catch (err) {
          console.error('[Updater] Direct spawn failed:', err)
        }
      }

      if (!launched) {
        console.error('[Updater] All methods failed to launch installer executable:', installerPath)
        return false
      }
    } else {
      const openErr = await shell.openPath(installerPath)
      if (openErr) {
        console.error('[Updater] Failed to open installer on non-windows:', openErr)
        return false
      }
      launched = true
    }

    // O aplicativo NÃO deve fechar a si mesmo aqui!
    // O instalador NSIS (build/installer.nsh) possui customInit com:
    //   nsExec::Exec `"$SYSDIR\taskkill.exe" /F /IM "Lira.exe" /T`
    //   nsExec::Exec `"$SYSDIR\taskkill.exe" /F /IM "process-audio-capture.exe" /T`
    // O instalador assume o controle e encerra o Lira no momento exato em que inicializa.
    // Manter o Lira aberto garante que se o usuário estiver aguardando o prompt do UAC,
    // ou se o instalador levar alguns segundos para carregar, o app não desapareça,
    // e caso o lançamento falhe, a interface continue acessível com opção de tentar novamente.
    console.log('[Updater] Installer launched. Waiting for installer to take control and close the app.')
    return true
  } catch (err) {
    console.error('[Updater] Failed to apply update:', err)
    return false
  } finally {
    applyingUpdate = false
  }
}

function supportsUpdateBackup(): boolean {
  return process.platform === 'win32' && app.isPackaged && !isMultiInstance && hasUpdaterScripts(process.resourcesPath)
}

ipcMain.handle('get-update-backup', (event) => {
  if (event.sender !== mainWindow?.webContents || !supportsUpdateBackup()) return { supported: false }
  return getUpdateBackupStatus(getCurrentInstallDir(), defaultUserData, process.resourcesPath)
    .then(status => ({ supported: true, ...status }))
})

function canMaintainUpdateBackup(): boolean {
  return supportsUpdateBackup() && !maintainingUpdateBackup && !applyingUpdate && activeUpdateDownloads === 0
}

ipcMain.handle('restore-update-backup', async (event, version: string) => {
  if (event.sender !== mainWindow?.webContents || !canMaintainUpdateBackup() || typeof version !== 'string' || !version) return false

  maintainingUpdateBackup = true
  let launched = false
  try {
    const installDir = getCurrentInstallDir()
    const backup = await getUpdateBackupStatus(installDir, defaultUserData, process.resourcesPath)
    if (backup.version !== version) return false
    launched = await launchIncrementalApplier({
      installDir,
      userDataDir: defaultUserData,
      resourcesPath: process.resourcesPath,
      restoreBackup: true,
      waitPid: process.pid,
      launchAfter: true,
    })
    if (launched) exitForUpdate()
    return launched
  } catch (error) {
    console.error('[Updater] Could not start backup restoration:', error)
    return false
  } finally {
    if (!launched) maintainingUpdateBackup = false
  }
})

ipcMain.handle('clear-update-backups', async (event) => {
  if (event.sender !== mainWindow?.webContents || !canMaintainUpdateBackup()) return false

  maintainingUpdateBackup = true
  try {
    await clearUpdateBackups(getCurrentInstallDir(), defaultUserData, process.resourcesPath)
    return true
  } catch (error) {
    console.error('[Updater] Could not clear update backups:', error)
    return false
  } finally {
    maintainingUpdateBackup = false
  }
})

ipcMain.handle('download-update', async (event, downloadUrl: string, targetVersion?: string) => {
  const release = verifiedWindowsReleases.latest
  if (!isTrustedAppFrame(event) || !matchesUpdateVersion(targetVersion) || downloadUrl !== release?.downloadUrl) return false
  return await performDownloadUpdate(downloadUrl, release.latestVersion)
})

ipcMain.handle('set-update-download-paused', (_event, paused: boolean) => {
  if (paused) updateDownloadGate.pause()
  else updateDownloadGate.resume()
  return true
})

ipcMain.handle('apply-update', async (event, targetVersion?: string) => {
  if (!isTrustedAppFrame(event)) return false
  return await performApplyUpdate(targetVersion)
})

ipcMain.handle('is-update-downloaded', (_event, targetVersion?: string) => {
  return checkIsUpdateDownloaded(targetVersion)
})

ipcMain.handle('download-and-install-update', async (event, downloadUrl: string, targetVersion?: string) => {
  const release = verifiedWindowsReleases.latest
  if (!isTrustedAppFrame(event) || !matchesUpdateVersion(targetVersion) || downloadUrl !== release?.downloadUrl) return false
  const version = release.latestVersion
  const ok = await performDownloadUpdate(downloadUrl, version)
  if (ok) {
    return await performApplyUpdate(version)
  }
  return false
})

const parsecEchoHandler = createParsecEchoHandler(
  () => mainWindow?.webContents ?? null,
  () => configureParsecEcho({
    platform: process.platform,
    osRelease: getOsRelease(),
    packaged: app.isPackaged,
    executablePath: process.execPath,
    appData: app.getPath('appData'),
    programData: process.env.ProgramData,
    restartParsec: restartParsecProcess,
  }),
)
ipcMain.handle('configure-parsec-echo', parsecEchoHandler)

ipcMain.handle('open-external', async (event, url: string) => {
  if (!isTrustedAppFrame(event)) return
  const external = externalAppLink(url)
  if (external) await shell.openExternal(external)
})

ipcMain.handle('clipboard-copy-image', async (_event, dataUrl: string, text?: string) => {
  try {
    if (!dataUrl) return false
    const img = nativeImage.createFromDataURL(dataUrl)
    if (img.isEmpty()) return false
    if (text) {
      clipboard.write({ image: img, text })
    } else {
      clipboard.writeImage(img)
    }
    return true
  } catch (err) {
    console.error('Failed to copy image to clipboard in Electron:', err)
    return false
  }
})

const spotifyPlayback: SpotifyPlaybackController = new SpotifyPlaybackController({
  active: () => spotifyPlayer.isOpen && !spotifyLogin.isAuthenticating && !spotifyWindowHost.isClosing,
  canQueue: () => spotifyTabAudio.isActive,
  readPortFile: () => fs.promises.readFile(path.join(app.getPath('userData'), 'spotify-browser', 'DevToolsActivePort'), 'utf8'),
  json: playbackJson,
  connect: connectPlayback,
})
ipcMain.handle('get-spotify-playback-frame', () => spotifyPlayback.frame())
ipcMain.handle('queue-spotify-track', (_event, track, operationId: string) => spotifyPlayback.enqueue(track, operationId))
ipcMain.handle('get-spotify-search-suggestions', (_event, query: string, requesterId?: string) => spotifyPlayback.suggestions(query, requesterId))
ipcMain.handle('search-spotify-music', async (_event, query: string) => {
  const result = await spotifyPlayback.search(query)
  if (result.ok) spotifyWindowHost.show()
  return result
})
const spotifyTabAudio: SpotifyTabAudioController = new SpotifyTabAudioController({
  connect: () => spotifyPlayback.connectTab(),
  data: chunk => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('spotify-tab-audio-data', chunk) },
  ended: error => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('spotify-tab-audio-status', { status: 'error', detail: error }) },
})
const spotifyLoginMarker = () => path.join(app.getPath('userData'), 'spotify-browser', 'login-confirmed')
const spotifyLoginPendingMarker = () => path.join(app.getPath('userData'), 'spotify-browser', 'login-pending')
const spotifyLogin: SpotifyLoginController = new SpotifyLoginController({
  get profile() { return path.join(app.getPath('userData'), 'spotify-browser') },
  findBrowser: () => findSpotifyBrowser(process.env, fs.existsSync),
  launch: launchSpotifyBrowser,
  getProcess: () => querySpotifyBrowserProcess(path.join(app.getPath('userData'), 'spotify-browser')),
  confirmed: () => fs.existsSync(spotifyLoginMarker()),
  pending: () => fs.existsSync(spotifyLoginPendingMarker()),
  confirm: value => {
    fs.mkdirSync(path.join(app.getPath('userData'), 'spotify-browser'), { recursive: true })
    const keep = value ? spotifyLoginMarker() : spotifyLoginPendingMarker()
    const remove = value ? spotifyLoginPendingMarker() : spotifyLoginMarker()
    fs.writeFileSync(keep, '1', 'utf8')
    if (fs.existsSync(remove)) fs.unlinkSync(remove)
  },
  canLogin: () => !spotifyTabAudio.isActive,
  releasePlayer: async () => {
    spotifyPlayer.close()
    await spotifyTabAudio.stop()
    await spotifyWindowHost.dispose()
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('spotify:player-closed')
  },
  closeDebugBrowser: closeSpotifyControlledBrowser,
  openPlayer: url => spotifyPlayer.open(url),
  warmPlayer: () => spotifyPlayer.warm(),
})
const spotifyClosingResult = () => ({ ok: false, error: 'Aguarde o Spotify fechar para abrir novamente.' })
ipcMain.handle('open-spotify-login', () => spotifyWindowHost.isClosing ? spotifyClosingResult() : spotifyLogin.open())
ipcMain.handle('complete-spotify-login', () => spotifyWindowHost.isClosing ? spotifyClosingResult() : spotifyLogin.complete())
ipcMain.handle('get-spotify-login-state', () => spotifyLogin.state())
ipcMain.handle('start-spotify-tab-audio', () => spotifyWindowHost.isClosing ? spotifyClosingResult() : spotifyLogin.isAuthenticating
  ? { ok: false, error: 'Conclua o login no Spotify antes de transmitir como DJ.' }
  : spotifyTabAudio.start())
ipcMain.handle('stop-spotify-tab-audio', async () => { spotifyPlayback.cancelQueuedTracks(); await spotifyTabAudio.stop(); return true })
ipcMain.handle('spotify-playback-command', (_event, command: SpotifyPlaybackCommand) => spotifyPlayback.command(command))
ipcMain.handle('open-spotify-player', (_event, url?: string) => spotifyWindowHost.isClosing ? spotifyClosingResult() : spotifyLogin.openPlayer(url))
ipcMain.handle('warm-spotify-player', () => spotifyWindowHost.isClosing ? spotifyClosingResult() : spotifyLogin.warmPlayer())
ipcMain.handle('close-spotify-player', async () => {
  spotifyPlayback.cancelQueuedTracks()
  spotifyLogin.cancel()
  spotifyPlayer.close()
  try { await spotifyWindowHost.close(); return { ok: true } }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Não foi possível fechar o Spotify.' } }
})

export interface SpotifyCurrentTrack {
  isRunning: boolean
  isPlaying: boolean
  track?: string
  artist?: string
  rawTitle?: string
}

let lastSpotifyTrack: SpotifyCurrentTrack = { isRunning: false, isPlaying: false }
let spotifyPollTimer: NodeJS.Timeout | null = null

function querySpotifyCurrentTrack(): Promise<SpotifyCurrentTrack> {
  return new Promise((resolve) => {
    // 2. Windows native check using tasklist to inspect Spotify desktop window title
    if (process.platform === 'win32') {
      execFile(
        'tasklist',
        ['/v', '/fo', 'csv', '/fi', 'imagename eq spotify.exe'],
        { timeout: 2500 },
        (err, stdout) => {
          if (err || !stdout) {
            return resolve({ isRunning: false, isPlaying: false })
          }
          const lines = stdout.trim().split(/\r?\n/)
          let isRunning = false
          for (const line of lines) {
            if (!line.toLowerCase().includes('spotify.exe')) continue
            isRunning = true
            const matches = [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1])
            if (matches.length >= 9) {
              const windowTitle = matches[matches.length - 1].trim()
              if (!windowTitle || windowTitle === 'N/A' || windowTitle === 'OleMainThreadWndName') {
                continue
              }
              const lower = windowTitle.toLowerCase()
              if (['spotify', 'spotify free', 'spotify premium'].includes(lower)) {
                continue
              }
              const dashIdx = windowTitle.indexOf(' - ')
              if (dashIdx !== -1) {
                const artist = windowTitle.slice(0, dashIdx).trim()
                const track = windowTitle.slice(dashIdx + 3).trim()
                return resolve({ isRunning: true, isPlaying: true, artist, track, rawTitle: windowTitle })
              }
              return resolve({ isRunning: true, isPlaying: true, artist: '', track: windowTitle, rawTitle: windowTitle })
            }
          }
          resolve({ isRunning, isPlaying: false })
        }
      )
      return
    }

    // 3. macOS native check using osascript
    if (process.platform === 'darwin') {
      exec(
        `osascript -e 'tell application "Spotify" to if player state is playing then return (name of current track & " - " & artist of current track) else return "PAUSED"' 2>/dev/null`,
        { timeout: 2000 },
        (err, stdout) => {
          if (err || !stdout) return resolve({ isRunning: false, isPlaying: false })
          const out = stdout.trim()
          if (!out || out === 'PAUSED') return resolve({ isRunning: true, isPlaying: false })
          const parts = out.split(' - ')
          resolve({ isRunning: true, isPlaying: true, track: parts[0] || out, artist: parts[1] || '' })
        }
      )
      return
    }

    resolve({ isRunning: false, isPlaying: false })
  })
}

function startSpotifyPoll() {
  if (spotifyPollTimer) return
  spotifyPollTimer = setInterval(async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    try {
      const current = await querySpotifyCurrentTrack()
      const changed =
        current.isPlaying !== lastSpotifyTrack.isPlaying ||
        current.track !== lastSpotifyTrack.track ||
        current.artist !== lastSpotifyTrack.artist
      if (changed) {
        lastSpotifyTrack = current
        mainWindow.webContents.send('spotify:track-changed', current)
      }
    } catch {}
  }, 3000)
}

ipcMain.handle('get-spotify-current-track', async () => {
  return querySpotifyCurrentTrack()
})

ipcMain.handle('find-spotify-source', () => spotifyPlayer.source().catch(() => null))

function getDataDirectory(): string {
  const projectSrcData = path.join(process.cwd(), 'src', 'data')
  if (!app.isPackaged && fs.existsSync(path.join(process.cwd(), 'src'))) {
    if (!fs.existsSync(projectSrcData)) {
      fs.mkdirSync(projectSrcData, { recursive: true })
    }
    ensureNativeSpacesFile(path.join(projectSrcData, 'nativeSpaces.json'))
    return projectSrcData
  }
  const userDataDir = path.join(app.getPath('userData'), 'data')
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true })
  }
  ensureNativeSpacesFile(path.join(userDataDir, 'nativeSpaces.json'))
  return userDataDir
}

function getLogsDirectory(): string {
  const base = path.join(process.cwd(), 'src')
  const dir = !app.isPackaged && fs.existsSync(base)
    ? path.join(process.cwd(), 'logs')
    : path.join(app.getPath('userData'), 'logs')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

function rotateDiagLog(filePath: string, maxBytes: number = 5 * 1024 * 1024, keep: number = 3) {
  try {
    if (!fs.existsSync(filePath)) return
    if (fs.statSync(filePath).size < maxBytes) return
    for (let i = keep - 1; i >= 1; i--) {
      const older = `${filePath}.${i}`
      const newer = `${filePath}.${i + 1}`
      if (fs.existsSync(older)) {
        if (i + 1 > keep) fs.unlinkSync(older)
        else fs.renameSync(older, newer)
      }
    }
    fs.renameSync(filePath, `${filePath}.1`)
  } catch (err) {
    console.warn('[DiagLog] rotation failed:', err)
  }
}

ipcMain.handle('diagnostic-log-batch', async (_event, entries: unknown[]) => {
  try {
    if (!Array.isArray(entries) || entries.length === 0) return { ok: true, path: null as string | null }
    const dir = getLogsDirectory()
    const day = new Date().toISOString().slice(0, 10)
    const filePath = path.join(dir, `call-debug-${day}.log`)
    rotateDiagLog(filePath)
    const lines = entries.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('\n') + '\n'
    fs.appendFileSync(filePath, lines, 'utf-8')
    return { ok: true, path: filePath }
  } catch (err) {
    console.error('[DiagLog] append failed:', err)
    return { ok: false, path: null as string | null }
  }
})

const rendererSessions = new Set<string>()
ipcMain.handle('renderer-log-batch', (event, records: unknown) => {
  const batch = sanitizeRecords(records)
  for (const record of batch) {
    if (record.session && !rendererSessions.has(record.session)) {
      rendererSessions.add(record.session)
      writeMainDiagnostic('main', 'renderer-session', {
        session: record.session,
        window: BrowserWindow.fromWebContents(event.sender)?.id ?? null,
      })
    }
    if (record.level === 'error') {
      appTrail.add({
        t: record.t,
        cat: 'renderer',
        event: 'error',
        key: record.fp,
        data: { session: record.session, scope: record.scope, message: record.message.split('\n')[0].slice(0, 160), fp: record.fp },
      })
    }
  }
  appLog.writeBatch(batch)
  return { ok: true }
})

ipcMain.handle('open-logs-folder', async () => {
  try {
    const dir = getLogsDirectory()
    await shell.openPath(dir)
    return dir
  } catch (err) {
    console.error('[DiagLog] open folder failed:', err)
    return null
  }
})

ipcMain.handle('export-log-bundle', async () => {
  try {
    appLog.flushReports()
    const bundle = await createLogBundle({
      logsDir: getLogsDirectory(),
      outDir: app.getPath('downloads'),
      info: { session: MAIN_SESSION, ...(mainReportContext().app as Record<string, unknown>) },
    })
    writeMainDiagnostic('main', 'log-bundle', { files: bundle.files.length, skipped: bundle.skipped.length, bytes: bundle.bytes })
    shell.showItemInFolder(bundle.path)
    return { ok: true, path: bundle.path as string | null }
  } catch (err) {
    console.error('[DiagLog] log bundle failed:', err)
    return { ok: false, path: null as string | null }
  }
})

ipcMain.handle('report-issue', async (_event, payload: { title: string; description: string; attachments?: any[] }) => {
  try {
    appLog.flushReports()
    return await createGithubIssue({
      title: payload.title,
      description: payload.description,
      logsDir: getLogsDirectory(),
      attachments: payload.attachments,
    })
  } catch (err) {
    console.error('[ReportIssue] failed:', err)
    return { ok: false, error: err instanceof Error ? err.message : String(err), method: 'web' as const }
  }
})

function assetAtlasDirectory(): string {
  return app.isPackaged
    ? path.join(app.getPath('userData'), 'assets', 'library')
    : path.join(process.cwd(), 'public', 'assets', 'library')
}

ipcMain.handle('load-asset-atlas', () => readAssetAtlas(assetAtlasDirectory()))
ipcMain.handle('load-individual-library', () => readIndividualLibrary(assetAtlasDirectory()))
ipcMain.handle('save-individual-library', async (_event, packet) => {
  await stageBundledLibraryImages(assetAtlasDirectory(), packet, path.join(app.getAppPath(), 'dist', 'assets', 'library'))
  await writeIndividualLibraryLatest(assetAtlasDirectory(), packet)
  return readIndividualLibrary(assetAtlasDirectory())
})
ipcMain.handle('save-asset-atlas', async (_event, pair) => {
  await writeAssetAtlasLatest(assetAtlasDirectory(), pair)
  return true
})

ipcMain.handle('complete-asset-atlas-migration', async () => {
  if (!await readIndividualLibrary(assetAtlasDirectory()) && !await readAssetAtlas(assetAtlasDirectory())) throw new Error('Biblioteca migrada ausente')
  const file = path.join(getDataDirectory(), 'nativeAssets.json')
  if (app.isPackaged && fs.existsSync(file)) fs.unlinkSync(file)
  return true
})

ipcMain.handle('load-native-assets', async () => {
  try {
    const dataDir = getDataDirectory()
    const filePath = path.join(dataDir, 'nativeAssets.json')
    if (fs.existsSync(filePath)) {
      return readNativeDataFile(filePath)
    }
  } catch (err) {
    console.error('[NativeAssets] Load error:', err)
  }
  return null
})

ipcMain.handle('save-native-spaces', async (event, spaces: unknown) => {
  if (!isTrustedAppFrame(event) || !Array.isArray(spaces) ||
      !spaces.every(space => savedSpaceSchema.safeParse(space).success)) return false
  try {
    const dataDir = getDataDirectory()
    const filePath = path.join(dataDir, 'nativeSpaces.json')
    await writeNativeSpacesFileLatest(filePath, spaces)
    console.log('[NativeSpaces] Saved to', filePath)
    return true
  } catch (err) {
    console.error('[NativeSpaces] Save error:', err)
    return false
  }
})

ipcMain.handle('load-native-spaces', async () => {
  try {
    const dataDir = getDataDirectory()
    const filePath = path.join(dataDir, 'nativeSpaces.json')
    return readNativeSpacesFile(filePath)
  } catch (err) {
    console.error('[NativeSpaces] Load error:', err)
  }
  return null
})

ipcMain.handle('spaces:list', async () => {
  try {
    return await readModularSpacesIndex(getDataDirectory())
  } catch (err) {
    console.error('[SpacesStore] List error:', err)
    return null
  }
})

ipcMain.handle('spaces:load-map', async (_event, spaceId: string) => {
  try {
    return await readModularSpaceMap(getDataDirectory(), spaceId)
  } catch (err) {
    console.error('[SpacesStore] Load map error:', err)
    return null
  }
})

ipcMain.handle('spaces:save', async (_event, payload: { summary: any; mapData: any }) => {
  try {
    if (!payload?.summary?.id || !payload?.mapData) return null
    return await writeModularSpace(getDataDirectory(), payload.summary, payload.mapData)
  } catch (err) {
    console.error('[SpacesStore] Save error:', err)
    return null
  }
})

ipcMain.handle('spaces:update-meta', async (_event, payload: { spaceId: string; partial: any }) => {
  try {
    if (!payload?.spaceId || !payload?.partial) return null
    return await updateModularSpaceMetadata(getDataDirectory(), payload.spaceId, payload.partial)
  } catch (err) {
    console.error('[SpacesStore] Update metadata error:', err)
    return null
  }
})

ipcMain.handle('spaces:delete', async (_event, spaceId: string) => {
  try {
    return await deleteModularSpace(getDataDirectory(), spaceId)
  } catch (err) {
    console.error('[SpacesStore] Delete error:', err)
    return false
  }
})

ipcMain.handle('spaces:import-legacy', async (_event, records: unknown[]) => {
  try {
    if (!Array.isArray(records)) return null
    return await importLegacyModularSpaces(getDataDirectory(), records)
  } catch (err) {
    console.error('[SpacesStore] Import legacy error:', err)
    return null
  }
})

function getPresenceDirectory(): string {
  const dir = path.join(defaultUserData, 'local-presence')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  }
  return dir
}

function getMessagesDirectory(): string {
  const dir = path.join(defaultUserData, 'local-messages')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  }
  return dir
}

function canEncryptCrossMessages(): boolean {
  return safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
}

const CROSS_MESSAGE_TTL_MS = 10 * 60 * 1000

ipcMain.handle('cross-message-storage:available', () => canEncryptCrossMessages())

function writeCrossMessage(file: string, message: Record<string, unknown>): void {
  const ciphertext = safeStorage.encryptString(JSON.stringify(message)).toString('base64')
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    fs.writeFileSync(temporary, JSON.stringify({ version: 1, ciphertext }), 'utf-8')
    fs.renameSync(temporary, file)
  } finally {
    fs.rmSync(temporary, { force: true })
  }
}

function readCrossMessage(file: string) {
  const stored = JSON.parse(fs.readFileSync(file, 'utf-8'))
  if (stored.version === 1 && typeof stored.ciphertext === 'string') {
    return JSON.parse(safeStorage.decryptString(Buffer.from(stored.ciphertext, 'base64')))
  }
  throw new Error('Formato de mensagem local inválido.')
}

function isCrossMessageId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-z0-9_-]{1,200}$/i.test(id)
}

let localPresence: { userId: string; name: string } | null = null

ipcMain.handle('broadcast-presence', async (event, presence: any) => {
  try {
    if (!isTrustedAppFrame(event) || !isCrossMessageId(presence?.userId)) return []
    const parsed = userPresenceSchema.safeParse({ ...presence, lastHeartbeat: Date.now() })
    if (!parsed.success) return []
    if (localPresence && parsed.data.userId !== localPresence.userId) return []
    const dir = getPresenceDirectory()
    const myFile = path.join(dir, `user_${parsed.data.userId}.json`)
    const temporary = path.join(dir, `${randomUUID()}.tmp`)
    try {
      fs.writeFileSync(temporary, JSON.stringify(parsed.data), { flag: 'wx', mode: 0o600 })
      fs.renameSync(temporary, myFile)
      localPresence = { userId: parsed.data.userId, name: parsed.data.name }
    } finally {
      fs.rmSync(temporary, { force: true })
    }

    const now = Date.now()
    const activePresences: any[] = []
    const files = fs.readdirSync(dir)
    for (const f of files) {
      if (!f.startsWith('user_') || !f.endsWith('.json')) continue
      const filePath = path.join(dir, f)
      try {
        const raw = fs.readFileSync(filePath, 'utf-8')
        const data = JSON.parse(raw)
        if (now - data.lastHeartbeat > 8000) {
          try { fs.unlinkSync(filePath) } catch (e) {}
        } else {
          activePresences.push(data)
        }
      } catch (err) {}
    }
    return activePresences
  } catch (err) {
    console.warn('[Presence] broadcast-presence error:', err)
    return []
  }
})

ipcMain.handle('remove-presence', async (event, userId: string) => {
  try {
    if (!isTrustedAppFrame(event) || !isCrossMessageId(userId) || localPresence?.userId !== userId) return
    const dir = getPresenceDirectory()
    const myFile = path.join(dir, `user_${userId}.json`)
    if (fs.existsSync(myFile)) {
      try { fs.unlinkSync(myFile) } catch (e) {}
    }
  } catch (err) {}
})

ipcMain.handle('send-cross-message', async (event, message: any) => {
  try {
    if (!isTrustedAppFrame(event) || !localPresence || message?.senderId !== localPresence.userId ||
        !isCrossMessageId(message?.id) || !canEncryptCrossMessages()) return false
    if (message.isStatusReceipt === true) {
      if (!['sent', 'delivered', 'read'].includes(message.status) ||
          typeof message.recipientId !== 'string' || !Number.isFinite(message.timestamp) ||
          (message.targetMessageId !== undefined && !isCrossMessageId(message.targetMessageId))) return false
    } else if (!chatMessageSchema.safeParse(message).success) {
      return false
    }
    const dir = getMessagesDirectory()
    const file = path.join(dir, `msg_${message.id}.json`)
    writeCrossMessage(file, { ...message, savedAt: Date.now() })

    if (message.friendRequest?.requestId) {
      try {
        const files = fs.readdirSync(dir)
        for (const f of files) {
          if (!f.startsWith('msg_') || !f.endsWith('.json') || f === `msg_${message.id}.json`) continue
          const otherPath = path.join(dir, f)
          try {
            const data = readCrossMessage(otherPath)
            if (data.friendRequest?.requestId === message.friendRequest.requestId &&
              data.recipientId === message.senderId && data.senderId === message.recipientId) {
              data.friendRequest.status = message.friendRequest.status
              writeCrossMessage(otherPath, data)
            }
          } catch (e) {}
        }
      } catch (e) {}
    }

    if (message.isStatusReceipt === true && isCrossMessageId(message.targetMessageId)) {
      try {
        const targetPath = path.join(dir, `msg_${message.targetMessageId}.json`)
        if (fs.existsSync(targetPath)) {
          const data = readCrossMessage(targetPath)
          if (data.recipientId === message.senderId && data.senderId === message.recipientId) {
            data.status = message.status
            writeCrossMessage(targetPath, data)
          }
        }
      } catch (e) {}
    }

    return true
  } catch (err) {
    console.warn('[Presence] send-cross-message error:', err)
    return false
  }
})

ipcMain.handle('fetch-cross-messages', async (event, payload: { forUserId: string }) => {
  try {
    if (!isTrustedAppFrame(event)) return []
    if (!localPresence || payload?.forUserId !== localPresence.userId || !canEncryptCrossMessages()) return []
    const { userId, name } = localPresence
    const dir = getMessagesDirectory()
    const files = fs.readdirSync(dir)
    const now = Date.now()
    const matching: any[] = []
    for (const f of files) {
      if (!f.startsWith('msg_') || !f.endsWith('.json')) continue
      const filePath = path.join(dir, f)
      try {
        const data = readCrossMessage(filePath)
        if (now - data.savedAt > CROSS_MESSAGE_TTL_MS) {
          try { fs.unlinkSync(filePath) } catch (e) {}
          continue
        }
        const matchesUser = data.recipientId === userId ||
          (!data.recipientId && typeof data.recipientName === 'string' && data.recipientName.toLowerCase() === name.toLowerCase())

        if (matchesUser) {
          matching.push(data)
        }
      } catch (err) {}
    }
    return matching
  } catch (err) {
    return []
  }
})

let lanSocket: dgram.Socket | null = null

function initNetworkTriggerAndLanDiscovery() {
  try {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    socket.on('error', (err: any) => {
      if (err?.code === 'EADDRINUSE') {
        console.log('[Network/Firewall] Porta 41234 em uso, operando como instância secundária na rede local.')
        return
      }
      console.warn('[Network/Firewall] UDP Socket warning:', err?.message || err)
    })
    socket.on('listening', () => {
      const addr = socket.address()
      console.log(`[Network/Firewall] UDP listening na porta ${addr.port} (permissão de firewall disparada).`)
      try {
        socket.setBroadcast(true)
      } catch (e) {}
    })
    const portToBind = isMultiInstance ? 0 : 41234
    socket.bind(portToBind, '0.0.0.0')
    lanSocket = socket
  } catch (err) {
    console.warn('[Network/Firewall] Falha ao iniciar socket UDP:', err)
  }
}

let localPeerServer: ReturnType<typeof startLocalSignalingServer> | undefined
let localPeerPort = 9000
let localPeerReady = false
let localPeerIPv6 = false
const lanAdmissionSecret = randomBytes(32)
const lanKeyForTarget = (target: string) => createHmac('sha256', lanAdmissionSecret).update(target).digest('hex')
const lanRegistrationKey = randomBytes(32).toString('hex')
let lanCertificate: string | undefined

async function initLocalPeerServer() {
  try {
    const peerPkg = await import('peer')
    const PeerServer = (peerPkg as any).PeerServer || (peerPkg as any).default?.PeerServer
    if (typeof PeerServer !== 'function') {
      console.warn('[P2P Server] PeerServer export not found in peer package')
      return
    }

    const { ssl, certificate } = await createLanTls()
    localPeerServer = startLocalSignalingServer(PeerServer, {
      ssl,
      keyForTarget: lanKeyForTarget,
      registrationKey: lanRegistrationKey,
      onReady: ({ port, ipv6 }) => {
        lanCertificate = certificate
        localPeerReady = true
        localPeerPort = port
        localPeerIPv6 = ipv6
        console.log(`[P2P Server] Embedded signaling server active on port ${port} (${ipv6 ? 'IPv4/IPv6' : 'IPv4'})`)
      },
      onError: error => console.warn('[P2P Server] Failed to bind signaling server:', error),
    })
  } catch (err) {
    console.warn('[P2P Server] Failed to initialize embedded peer server:', err)
  }
}

ipcMain.on('get-signaling-port-sync', (event) => {
  event.returnValue = localPeerPort
})

function getLocalLanRegistration(): LanRegistration | null {
  return localPeerReady && lanCertificate ? { port: localPeerPort, certificate: lanCertificate, key: lanRegistrationKey } : null
}

ipcMain.handle('get-signaling-config', (event, target?: string) => {
  if (!isTrustedAppFrame(event)) return { port: localPeerPort, addresses: [] }
  return {
    port: localPeerPort,
    addresses: localPeerReady ? getLanAddresses(undefined, localPeerIPv6) : [],
    certificate: lanCertificate,
    admissionKey: localPeerReady && typeof target === 'string' && RANDOM_HOST_PEER_ID.test(target) ? lanKeyForTarget(target) : undefined,
  }
})

const lanSockets = new Map<string, { socket: ReturnType<typeof connectLanSignaling>; close: () => void }>()
ipcMain.on('lan-signaling:command', (event, socketId: string, command: LanSocketCommand) => {
  if (!isTrustedAppFrame(event) || typeof socketId !== 'string' || !/^[a-f0-9-]{36}$/.test(socketId) || !command) return
  const key = `${event.sender.id}:${event.frameId}:${socketId}`
  const current = lanSockets.get(key)
  if (command.type === 'close') { current?.close(); return }
  if (command.type === 'send') {
    if (current?.socket.readyState === 1 && typeof command.data === 'string' && Buffer.byteLength(command.data) <= 128000 &&
      current.socket.bufferedAmount < 1024 * 1024) current.socket.send(command.data)
    return
  }
  if (command.type !== 'open' || current) return
  const reply = (data: LanSocketEvent) => {
    if (!event.sender.isDestroyed() && isTrustedAppFrame(event)) event.reply('lan-signaling:event', socketId, data)
  }
  if (lanSockets.size >= 64) { reply({ type: 'error' }); return }
  try {
    const socket = connectLanSignaling(command, getLocalLanRegistration())
    let heartbeat: ReturnType<typeof setInterval> | undefined
    const close = () => { socket.terminate() }
    lanSockets.set(key, { socket, close })
    event.sender.once('destroyed', close)
    event.sender.once('render-process-gone', close)
    socket.on('open', () => {
      heartbeat = setInterval(() => {
        if (!isTrustedAppFrame(event)) close()
        else if (socket.readyState === 1) socket.send('{"type":"HEARTBEAT"}')
      }, 5000)
    })
    socket.on('message', (data, binary) => { if (!binary) reply({ type: 'message', data: data.toString() }) })
    socket.on('error', () => reply({ type: 'error' }))
    socket.on('close', () => {
      clearInterval(heartbeat)
      lanSockets.delete(key)
      event.sender.removeListener('destroyed', close)
      event.sender.removeListener('render-process-gone', close)
      reply({ type: 'close' })
    })
  } catch { reply({ type: 'error' }) }
})

function firewallExecutableLiteral(): string {
  const encodedPath = Buffer.from(process.execPath, 'utf16le').toString('base64')
  return "[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('" + encodedPath + "'))"
}

async function isFirewallRuleAllowed(): Promise<boolean> {
  if (process.platform !== 'win32') return true
  const script = `
$targetExe = ${firewallExecutableLiteral()}
try {
  $rules = (New-Object -ComObject HNetCfg.FwPolicy2).Rules
  $valid = @($rules | Where-Object {
    $_.Name -eq 'Lira Signaling' -and $_.ApplicationName -eq $targetExe -and $_.Enabled -and
    $_.Action -eq 1 -and $_.Direction -eq 1 -and $_.Protocol -eq 6 -and
    $_.LocalPorts -eq '9000-9031' -and ($_.Profiles -band 4) -eq 0
  })
  Write-Output ($valid.Count -gt 0)
} catch { Write-Output $false }
`
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  return new Promise(resolve => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { windowsHide: true }, (error, stdout) => resolve(!error && stdout.trim().toLowerCase() === 'true'))
  })
}

ipcMain.handle('check-firewall-status', async () => ({ isAllowed: await isFirewallRuleAllowed() }))

ipcMain.handle('request-firewall-access', async (event) => {
  if (!isTrustedAppFrame(event)) return { success: false }
  if (process.platform !== 'win32' || await isFirewallRuleAllowed()) return { success: true }

  const innerScript = `
$targetExe = ${firewallExecutableLiteral()}
$paths = @($targetExe, (Join-Path $env:LOCALAPPDATA 'Programs/lira/Lira.exe')) |
  Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -Unique
$netsh = Join-Path $env:SystemRoot 'System32/netsh.exe'
foreach ($path in $paths) {
  foreach ($rule in @('Lira', 'Lira Outbound', 'Lira Signaling', 'Lira Discovery')) {
    & $netsh advfirewall firewall delete rule "name=$rule" "program=$path" | Out-Null
  }
  & $netsh advfirewall firewall add rule 'name=Lira Signaling' dir=in action=allow "program=$path" protocol=TCP localport=9000-9031 enable=yes profile=private,domain | Out-Null
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & $netsh advfirewall firewall add rule 'name=Lira Discovery' dir=in action=allow "program=$path" protocol=UDP localport=41234 remoteip=localsubnet enable=yes profile=private,domain | Out-Null
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
exit 0
`
  const innerB64 = Buffer.from(innerScript, 'utf16le').toString('base64')
  const outerScript = `
try {
  $ps = Join-Path $PSHOME 'powershell.exe'
  $p = Start-Process $ps -Verb RunAs -Wait -PassThru -ArgumentList '-NoProfile', '-NonInteractive', '-EncodedCommand', '${innerB64}'
  exit $p.ExitCode
} catch { exit 1223 }
`
  const outerB64 = Buffer.from(outerScript, 'utf16le').toString('base64')
  return new Promise(resolve => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', outerB64],
      { windowsHide: true }, async (error) => {
        if (!error && await isFirewallRuleAllowed()) resolve({ success: true })
        else resolve({ success: false, error: 'Não foi possível aplicar as regras do Firewall do Windows.' })
      })
  })
})

ipcMain.handle('get-app-settings', () => {
  return trayManager?.getSettings() || { ...DEFAULT_APP_SETTINGS }
})

ipcMain.handle('set-app-settings', (_event, partial: Partial<AppSettings>) => {
  return trayManager?.updateSettings(partial) || { ...DEFAULT_APP_SETTINGS }
})

ipcMain.handle('secure-storage:available', (event) => {
  try {
    return isTrustedAppFrame(event) && canEncryptCrossMessages()
  } catch {
    return false
  }
})

const DM_STORAGE_SCOPE = 'lira:dm-history:v1\n'

function isDmHistory(value: string): boolean {
  if (value.length > 25_000_000) return false
  const entries: unknown = JSON.parse(value)
  return Array.isArray(entries) && entries.length <= 300 && entries.every((entry) => {
    const message = chatMessageSchema.safeParse(entry)
    return message.success && (message.data.channelId.startsWith('dm-') || !!message.data.recipientId)
  })
}

ipcMain.handle('secure-storage:encrypt', (event, plaintext: string) => {
  try {
    if (!isTrustedAppFrame(event) || typeof plaintext !== 'string' ||
        !canEncryptCrossMessages() || !isDmHistory(plaintext)) {
      return null
    }
    return safeStorage.encryptString(DM_STORAGE_SCOPE + plaintext).toString('base64')
  } catch {
    return null
  }
})

ipcMain.handle('secure-storage:decrypt', (event, ciphertextB64: string) => {
  try {
    if (!isTrustedAppFrame(event) || typeof ciphertextB64 !== 'string' ||
        ciphertextB64.length > 34_000_000 || !canEncryptCrossMessages()) {
      return null
    }
    const value = safeStorage.decryptString(Buffer.from(ciphertextB64, 'base64'))
    if (value.startsWith(DM_STORAGE_SCOPE)) return value.slice(DM_STORAGE_SCOPE.length)
    return isDmHistory(value) ? value : null
  } catch {
    return null
  }
})

ipcMain.handle('meeting-summary:request', async (
  event,
  payload: { url?: unknown; headers?: unknown; body?: unknown },
) => {
  if (!isTrustedAppFrame(event)) {
    return { ok: false, status: 0, bodyText: '', error: 'forbidden' }
  }
  const url = allowLlmEndpointUrl(payload?.url)
  if (!url) {
    return { ok: false, status: 0, bodyText: '', error: 'invalid_url' }
  }
  const headers = sanitizeLlmRequestHeaders(payload?.headers)
  if (!headers || typeof payload?.body !== 'string' || !payload.body.length || payload.body.length > 2_000_000) {
    return { ok: false, status: 0, bodyText: '', error: 'invalid_payload' }
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: payload.body,
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    })
    const bodyText = (await response.text()).slice(0, 2_000_000)
    return { ok: response.ok, status: response.status, bodyText }
  } catch {
    return { ok: false, status: 0, bodyText: '', error: 'network_error' }
  }
})

ipcMain.handle('minimize-to-tray', () => {
  trayManager?.hideWindowToTray()
  return true
})

ipcMain.handle('quit-app', () => {
  if (trayManager) trayManager.setQuitting(true)
  app.quit()
  return true
})

ipcMain.handle(
  'show-native-notification',
  async (
    _event,
    options: {
      title: string
      body: string
      sound?: boolean
      tag?: string
      actions?: Array<{ type: 'button'; text: string }>
    }
  ) => {
    try {
      if (!Notification.isSupported()) return { ok: false, reason: 'unsupported' }
      const iconPath = runtimeAssetPath(app.getAppPath(), app.isPackaged, 'tray-icon.png')
      const notif = new Notification({
        title: options.title,
        body: options.body,
        icon: fs.existsSync(iconPath) ? iconPath : undefined,
        silent: options.sound === false,
        actions: options.actions?.map((a) => ({ type: 'button' as const, text: a.text })),
      })

      notif.on('click', () => {
        trayManager?.showAndFocusWindow()
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('notification-action', {
            tag: options.tag,
            action: 'click',
          })
        }
      })

      notif.on('action', (_actionEvent, index) => {
        trayManager?.showAndFocusWindow()
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('notification-action', {
            tag: options.tag,
            action: 'button',
            buttonIndex: index,
          })
        }
      })

      notif.show()
      return { ok: true }
    } catch (err) {
      console.warn('[Notification] Failed to show native notification:', err)
      return { ok: false, error: String(err) }
    }
  }
)

ipcMain.handle('get-system-idle-time', () => {
  try {
    return powerMonitor.getSystemIdleTime()
  } catch (err) {
    return 0
  }
})

let spotifyQuitCleanup: Promise<void> | null = null
let spotifyQuitReady = false
app.on('before-quit', event => {
  stopGStreamerWarmup()
  stopAllNativeLives()
  spotifyLogin.cancel()
  if (!spotifyQuitReady && (spotifyWindowHost.browser || spotifyPlayer.isOpen || spotifyPlayer.isOpening)) {
    event.preventDefault()
    if (!spotifyQuitCleanup) {
      spotifyQuitCleanup = spotifyWindowHost.close().then(() => {
        spotifyQuitReady = true
        app.quit()
      }).catch(error => {
        spotifyQuitCleanup = null
        trayManager?.setQuitting(false)
        spotifyWindowHost.show()
        console.error('[Spotify window] Não foi possível liberar o navegador ao sair.', error)
      })
    }
  }
  if (!spotifyQuitCleanup) void spotifyTabAudio.stop()
  spotifyPlayer.close()
  if (trayManager) {
    trayManager.setQuitting(true)
  }
})

function launchSilentFullInstaller(installerPath: string, launchAfter: boolean): boolean {
  try {
    try {
      execFileSync('compact.exe', ['/U', '/F', installerPath], { windowsHide: true, stdio: 'ignore' })
      execFileSync('compact.exe', ['/U', '/EXE', installerPath], { windowsHide: true, stdio: 'ignore' })
    } catch {}
    const args = ['/S', ...(launchAfter ? [] : ['/NOLAUNCH'])]
    const child = spawn(installerPath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    })
    child.unref()
    return true
  } catch (err) {
    console.warn('[StartupUpdate] Failed to spawn silent full installer:', err)
    return false
  }
}

app.whenReady().then(async () => {
  protocol.handle('lira-board-font', createBoardFontHandler(path.join(__dirname, '../dist/excalidraw-assets/fonts')))
  const cspMode = !app.isPackaged && process.env.VITE_DEV_SERVER_URL ? 'development' : 'production'
  const configuredTurnUrls = [
    typeof __LIRA_TURN_CREDENTIALS_URL__ === 'string'
      ? __LIRA_TURN_CREDENTIALS_URL__
      : process.env.VITE_TURN_CREDENTIALS_URL,
    typeof __LIRA_METERED_TURN_CREDENTIALS_URL__ === 'string'
      ? __LIRA_METERED_TURN_CREDENTIALS_URL__
      : process.env.VITE_METERED_TURN_CREDENTIALS_URL,
  ].filter((value): value is string => Boolean(value))
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: applyContentSecurityPolicyHeaders(details.responseHeaders, {
        mode: cspMode,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        extraConnectOrigins: configuredTurnUrls,
      }),
    })
  })
  if (process.platform === 'win32') {
    app.setAppUserModelId(appInstance.appUserModelId)
  }

  if (isStartupUpdateMode) {
    const bootSettings = readSettingsFromDisk(defaultUserData)
    const outcome = await runStartupUpdateRoutine({
      settings: bootSettings,
      isPackaged: app.isPackaged,
      platform: process.platform,
      installDir: getCurrentInstallDir(),
      userDataDir: defaultUserData,
      resourcesPath: process.resourcesPath,
      pid: process.pid,
      isUserLaunchRequested: () => startupUserLaunchRequested,
      checkUpdate: (interactive) => checkWindowsUpdate(interactive ? 6000 : undefined),
      prepareIncremental: (options) => prepareIncrementalUpdate({
        ...options,
        installedVersion: app.getVersion() || '1.0.0',
        signedRelease: verifiedWindowsReleases.latest?.signedRelease,
      }),
      fallbackSilentFullUpdate: async (info, launchAfter) => {
        if (!info.downloadUrl || !info.assetDigest) return false
        const ver = info.latestVersion
        const installerPath = getInstallerPath(ver)
        const tempInstallerPath = `${installerPath}.tmp`
        cleanupOldInstallers(installerPath)
        if (!await matchesInstallerDigest(installerPath, info.assetDigest)) {
          try {
            await downloadUpdateFile(info.downloadUrl, tempInstallerPath, () => {}, {
              expectedSize: info.assetSize, allowUrl: allowWindowsReleaseUrl,
            })
            if (!await matchesInstallerDigest(tempInstallerPath, info.assetDigest)) throw new Error('Installer SHA-256 mismatch')
          } catch (err) {
            try { if (fs.existsSync(tempInstallerPath)) fs.unlinkSync(tempInstallerPath) } catch {}
            throw err
          }
          if (fs.existsSync(installerPath)) {
            try { fs.unlinkSync(installerPath) } catch {}
          }
          fs.renameSync(tempInstallerPath, installerPath)
        }
        return launchSilentFullInstaller(installerPath, launchAfter || startupUserLaunchRequested)
      },
      delay: (ms) => new Promise<void>((resolve) => {
        if (startupUserLaunchRequested) {
          resolve()
          return
        }
        const timer = setTimeout(() => {
          wakeStartupWait = null
          resolve()
        }, ms)
        wakeStartupWait = () => {
          clearTimeout(timer)
          wakeStartupWait = null
          resolve()
        }
      }),
    })
    startupUpdateActive = false
    if (outcome.action === 'exit-silent' || outcome.action === 'apply-and-exit') {
      appLog.flushReports()
      app.exit(0)
      return
    }
    logSessionStart()
  }

  startupStep('ready')
  createWindow()
  startupStep('window-created')
  initNetworkTriggerAndLanDiscovery()
  initLocalPeerServer()
  startSpotifyPoll()
  scheduleGStreamerWarmup()
  if (process.platform === 'win32' && app.isPackaged) {
    void parsecEchoHandler.run().catch((err) => {
      console.warn('[ParsecEcho] Falha ao configurar proteção automática do Parsec:', err)
    })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    } else if (mainWindow) {
      trayManager?.showAndFocusWindow()
    }
  })
})

app.on('window-all-closed', () => {
  stopProcessAudioCapture()
  if (spotifyPollTimer) {
    clearInterval(spotifyPollTimer)
    spotifyPollTimer = null
  }
  if (lanSocket) {
    try {
      lanSocket.close()
    } catch (e) {}
  }
  if (localPeerServer) {
    try {
      localPeerServer.close()
    } catch (e) {}
    localPeerServer = undefined
  }
  if (trayManager) {
    trayManager.destroy()
    trayManager = null
  }
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
