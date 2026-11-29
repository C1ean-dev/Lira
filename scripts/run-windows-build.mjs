import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const cacheDir = path.join(projectRoot, '.scratch', 'build-cache')
const tsBuildInfoFile = path.join(cacheDir, 'tsconfig.tsbuildinfo')

function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(2)}s`
}

function createLinePrefixer(stream, label) {
  let pending = ''
  return {
    write(chunk) {
      pending += chunk.toString('utf8')
      const lines = pending.split(/\r?\n/)
      pending = lines.pop() ?? ''
      for (const line of lines) {
        stream.write(`[${label}] ${line}\n`)
      }
    },
    flush() {
      if (pending.length > 0) {
        stream.write(`[${label}] ${pending}\n`)
        pending = ''
      }
    },
  }
}

function runCommand(label, command, args, { env = process.env, streamOutput = true, prefix = false } = {}) {
  const startedAt = Date.now()
  let child
  const promise = new Promise((resolve, reject) => {
    child = spawn(command, args, {
      cwd: projectRoot,
      env,
      windowsHide: true,
      stdio: streamOutput && !prefix ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    })

    const stdoutPrefixer = prefix ? createLinePrefixer(process.stdout, label) : null
    const stderrPrefixer = prefix ? createLinePrefixer(process.stderr, label) : null
    let stderrTail = ''
    if (child.stdout) {
      child.stdout.on('data', chunk => {
        if (stdoutPrefixer) stdoutPrefixer.write(chunk)
        else if (streamOutput) process.stdout.write(chunk)
      })
    }
    if (child.stderr) {
      child.stderr.on('data', chunk => {
        stderrTail = (stderrTail + chunk.toString('utf8')).slice(-8192)
        if (stderrPrefixer) stderrPrefixer.write(chunk)
        else if (streamOutput) process.stderr.write(chunk)
      })
    }

    child.once('error', error => {
      reject(new Error(`[${label}] Failed to start (${command}): ${error.message}`))
    })
    child.once('close', (code, signal) => {
      stdoutPrefixer?.flush()
      stderrPrefixer?.flush()
      const elapsedMs = Date.now() - startedAt
      if (code === 0) {
        resolve({ label, elapsedMs })
        return
      }
      const reason = signal ? `signal ${signal}` : `exit code ${code}`
      const detail = stderrTail.trim() ? `\n${stderrTail.trim()}` : ''
      reject(new Error(`[${label}] Failed with ${reason} after ${formatSeconds(elapsedMs)}.${detail}`))
    })
  })

  return {
    label,
    promise,
    kill() {
      if (child && child.exitCode === null && child.signalCode === null) {
        try {
          child.kill()
        } catch {}
      }
    },
  }
}

function resolveBin(relPath) {
  const full = path.join(projectRoot, 'node_modules', ...relPath.split('/'))
  if (!fs.existsSync(full)) {
    throw new Error(`Required build binary not found: ${full}. Run npm ci first.`)
  }
  return full
}

async function runParallelTasks(tasks) {
  const active = tasks.map(task => runCommand(task.label, task.command, task.args, {
    env: task.env,
    streamOutput: true,
    prefix: true,
  }))

  let failed = false
  const wrapped = active.map(handle =>
    handle.promise.then(
      result => {
        console.log(`[build] ${result.label} finished in ${formatSeconds(result.elapsedMs)}`)
        return result
      },
      error => {
        if (!failed) {
          failed = true
          for (const sibling of active) {
            if (sibling !== handle) sibling.kill()
          }
        }
        throw error
      },
    ),
  )

  return Promise.all(wrapped)
}

async function main() {
  const buildStart = Date.now()
  fs.mkdirSync(cacheDir, { recursive: true })

  const tscBin = resolveBin('typescript/bin/tsc')
  const viteBin = resolveBin('vite/bin/vite.js')
  const electronBuilderBin = resolveBin('electron-builder/cli.js')

  const threadpoolSize = String(Math.min(16, Math.max(4, os.availableParallelism())))
  const buildEnv = {
    ...process.env,
    UV_THREADPOOL_SIZE: process.env.UV_THREADPOOL_SIZE || threadpoolSize,
    // differentialPackage: false skips 7z's differential -md=1m -ms=off preset and defaults to
    // solid -mx=9 (~165s). Level 3 keeps NSIS 7z fast (~8.5s) within ~2.6% of baseline installer size.
    ELECTRON_BUILDER_COMPRESSION_LEVEL: process.env.ELECTRON_BUILDER_COMPRESSION_LEVEL || '3',
  }
  // Ensure electron-builder never probes implicit CI publishing.
  delete buildEnv.GH_TOKEN

  const parallelStart = Date.now()
  console.log('[build] Starting parallel phase: native + gstreamer + tsc + vite build')
  await runParallelTasks([
    {
      label: 'native',
      command: 'powershell',
      args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join('scripts', 'build-process-audio.ps1')],
      env: buildEnv,
    },
    {
      label: 'gstreamer',
      command: process.execPath,
      args: [path.join('scripts', 'prepare-gstreamer-runtime.cjs')],
      env: buildEnv,
    },
    {
      label: 'tsc',
      command: process.execPath,
      args: [tscBin, '--noEmit', '--incremental', '--tsBuildInfoFile', tsBuildInfoFile],
      env: buildEnv,
    },
    {
      label: 'vite',
      command: process.execPath,
      args: [viteBin, 'build'],
      env: buildEnv,
    },
  ])
  console.log(`[build] Parallel phase completed in ${formatSeconds(Date.now() - parallelStart)}`)

  console.log('[build] Starting electron-builder --win --x64 --publish never')
  const packResult = await runCommand(
    'electron-builder',
    process.execPath,
    [electronBuilderBin, '--win', '--x64', '--publish', 'never'],
    { env: buildEnv, streamOutput: true, prefix: false },
  ).promise
  console.log(`[build] electron-builder completed in ${formatSeconds(packResult.elapsedMs)}`)
  console.log(`[build] Total Windows build completed in ${formatSeconds(Date.now() - buildStart)}`)
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
