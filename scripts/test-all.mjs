import { spawn } from 'node:child_process'
import { createSocket } from 'node:dgram'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function unitMaxWorkers(parallelism = availableParallelism()) {
  return Math.max(1, Math.min(4, Math.floor(parallelism / 2)))
}

/**
 * Parallelism budget in weight points. Suites are independent processes
 * (own ports, profiles and output dirs), so the limit is CPU/RAM, not
 * correctness — but oversubscribing makes the Electron journeys time out
 * waiting for their own UI, so heavy suites (unit workers, an Electron
 * pair) weigh 2, and the unit suite and the two-user journeys weigh 4:
 * overlapping them with anything heavy starves Electron startup past its
 * UI timeouts on small machines (measured on a 4-thread VM). Light suites
 * weigh 1. On a 4-thread machine the budget is 4: unit and each two-user
 * journey run alone, single-user journeys pair up, light suites fill
 * gaps. 8+ threads fit unit plus a single-user journey; 12+ fit unit
 * plus a two-user journey. Override with LIRA_TEST_ALL_CONCURRENCY.
 */
export function suiteConcurrency(parallelism = availableParallelism(), env = process.env) {
  const configured = Number.parseInt(env.LIRA_TEST_ALL_CONCURRENCY ?? '', 10)
  if (Number.isFinite(configured) && configured > 0) return configured
  return Math.max(1, Math.min(3, Math.floor(parallelism / 4)))
}

export function suiteBudget(parallelism = availableParallelism(), env = process.env) {
  return 2 + suiteConcurrency(parallelism, env) * 2
}

export function testSuites() {
  const nodeReporter = pathToFileURL(path.join(root, 'scripts/quiet-node-reporter.mjs')).href
  const nodeTest = (name, flag, file, extra = [], options = {}) => ({
    name, command: process.execPath,
    args: ['--test', ...extra, '--test-reporter', nodeReporter, ...[file].flat().map(entry => path.join(root, entry))],
    env: { [flag]: '1' },
    ...options,
  })
  const e2eJourney = (name, file, env = {}, weight = 2) => {
    const suite = nodeTest(name, 'LIRA_RUN_SYSTEM_E2E', file, ['--test-force-exit', '--test-concurrency=1'], { weight })
    suite.env = { ...suite.env, ...env }
    return suite
  }
  // Longest suites first so parallel lanes stay balanced (the queue is
  // consumed in order). Each system journey is a sequential story
  // internally, but the journeys are independent of each other (ephemeral
  // ports, own profiles/output/Vite cache), so they run as separate suites
  // in parallel lanes. This also aligns test:all with CI: telas-single and
  // telas-digibot previously ran only in the CI single-user job, and the
  // telas duo runs as its own suite instead of piggybacking on system.e2e
  // (LIRA_E2E_SKIP_TELAS_DUO stops the import there; CI is unchanged).
  return [
    { name: 'unit', weight: 4, command: process.execPath, args: [path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs'), 'run', 'src/__tests__', '--exclude', 'src/__tests__/core/productionTypes.test.ts', `--maxWorkers=${unitMaxWorkers()}`, '--reporter', path.join(root, 'scripts/quiet-vitest-reporter.mjs')] },
    e2eJourney('e2e:telas-duo', 'scripts/system-telas-duo.e2e.test.mjs', {}, 4),
    e2eJourney('e2e:system', 'scripts/system.e2e.test.mjs', { LIRA_E2E_SKIP_TELAS_DUO: '1' }, 4),
    // The production type-check is its own suite here instead of a Vitest
    // test occupying a unit worker; the unit suite excludes that one file
    // and this suite runs the identical check (same cache). CI still runs
    // it inside Vitest via test:unit:ci.
    { name: 'types', weight: 2, command: process.execPath, args: [path.join(root, 'scripts/check-production-types.mjs')] },
    e2eJourney('e2e:telas-single', 'scripts/system-telas-single.e2e.test.mjs'),
    e2eJourney('e2e:telas-digibot', 'scripts/system-telas-digibot-editor.e2e.test.mjs'),
    e2eJourney('e2e:single', 'scripts/system-single.e2e.test.mjs'),
    { name: 'migration', command: process.env.LIRA_PYTHON || 'python', args: [path.join(root, 'scripts/quiet-unittest.py'), path.join(root, 'scripts/test_migrate_individual_library.py')] },
    { name: 'noise:guards', command: process.env.LIRA_PYTHON || 'python', args: ['-B', path.join(root, 'scripts/quiet-unittest.py'), path.join(root, 'scripts/noise-benchmark/test_report.py')] },
    // These two establish real P2P media without the TURN/TCP harness the
    // system journeys use, so on a machine without UDP they only burn their
    // timeouts. runSuites probes UDP and skips them visibly instead.
    nodeTest('core:browser', 'LIRA_RUN_BROWSER_TESTS', ['scripts/core-realtime.browser.test.mjs', 'scripts/chat-scroll.browser.test.mjs'], ['--test-force-exit', '--test-concurrency=1'], { requiresUdp: true, weight: 2 }),
    nodeTest('whiteboard:browser', 'LIRA_RUN_WHITEBOARD_TESTS', 'scripts/whiteboard-editor.browser.test.mjs'),
    nodeTest('transcription:map', 'LIRA_RUN_SPACE_TRANSCRIPTION_TESTS', 'scripts/space-transcription.browser.test.mjs'),
    nodeTest('navigation:browser', 'LIRA_RUN_NAVIGATION_TESTS', 'scripts/navigation-responsive.browser.test.mjs'),
    nodeTest('invites:electron', 'LIRA_RUN_INVITE_TESTS', 'scripts/space-invite.electron.test.mjs', [], { requiresUdp: true, weight: 2 }),
    nodeTest('sprites:electron', 'LIRA_RUN_SPRITE_TESTS', 'scripts/individual-library.electron.test.mjs'),
    { name: 'noise:dynamics', command: process.execPath, args: [path.join(root, 'scripts/noise-benchmark.mjs'), '--dynamics-only', '--quiet', '--output=node_modules/.cache/noise-dynamics-check'] },
    nodeTest('transcription:electron', 'LIRA_RUN_TRANSCRIPTION_TESTS', 'scripts/transcription-module.electron.test.mjs'),
  ]
}

/** True when a UDP datagram can round-trip on loopback in this environment. */
export function probeUdp(timeoutMs = 750) {
  return new Promise(resolve => {
    const socket = createSocket('udp4')
    let settled = false
    const finish = ok => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { socket.close() } catch {}
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), timeoutMs)
    socket.once('error', () => finish(false))
    socket.once('message', () => finish(true))
    socket.bind(0, '127.0.0.1', () => {
      socket.send('lira-udp-probe', socket.address().port, '127.0.0.1', error => {
        if (error) finish(false)
      })
    })
  })
}

export function executeSuite(suite) {
  return new Promise(resolve => {
    const started = Date.now()
    const child = spawn(suite.command, suite.args, { cwd: root, env: { ...process.env, ...suite.env }, stdio: ['ignore', 'pipe', 'pipe'], shell: false })
    // Buffer each suite's output and print it whole on completion: with
    // parallel lanes, inherited stdio would interleave failure reports.
    // The quiet reporters keep this small (failures, warnings, slow tests).
    let output = ''
    child.stdout.on('data', chunk => { output += chunk })
    child.stderr.on('data', chunk => { output += chunk })
    child.once('error', error => {
      console.error(`[ERRO] ${suite.name}: ${error.message}`)
      resolve(1)
    })
    child.once('close', (code, signal) => {
      const result = code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1)
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      if (output.trim()) process.stdout.write(output.endsWith('\n') ? output : `${output}\n`)
      if (result) console.error(`[ERRO] ${suite.name}: execução encerrada com código ${result} (${seconds}s)`)
      else console.log(`[OK] ${suite.name} (${seconds}s)`)
      resolve(result)
    })
  })
}

/**
 * Runs every suite (no fail-fast: one failure must not hide the state of
 * the rest), up to `concurrency` at a time, and aggregates the result.
 * Suites flagged requiresUdp are skipped with a visible notice when the
 * UDP probe fails, unless LIRA_TEST_ALL_FORCE_UDP_SUITES=1.
 */
export async function runSuites(suites = testSuites(), execute = executeSuite, options = {}) {
  const budget = options.budget ?? (options.concurrency ? 2 + options.concurrency * 2 : suiteBudget())
  const udpAvailable = options.udpAvailable ?? (suites.some(suite => suite.requiresUdp) ? await probeUdp() : true)
  const forceUdp = process.env.LIRA_TEST_ALL_FORCE_UDP_SUITES === '1'
  const queue = []
  const skipped = []
  for (const suite of suites) {
    if (suite.requiresUdp && !udpAvailable && !forceUdp) skipped.push(suite)
    else queue.push(suite)
  }
  for (const suite of skipped) {
    console.log(`[SKIP] ${suite.name}: sem UDP neste ambiente (a suíte estabelece mídia P2P real e só pagaria timeout); force com LIRA_TEST_ALL_FORCE_UDP_SUITES=1`)
  }

  const results = new Map()
  const pending = [...queue]
  let usedWeight = 0
  await new Promise(resolveAll => {
    const pump = () => {
      // Start every queued suite that fits the remaining budget; a heavy
      // suite at the head does not block light ones behind it.
      for (let index = 0; index < pending.length;) {
        const suite = pending[index]
        const weight = suite.weight ?? 1
        if (usedWeight + weight > budget && usedWeight > 0) { index += 1; continue }
        pending.splice(index, 1)
        usedWeight += weight
        Promise.resolve(execute(suite)).then(code => {
          results.set(suite.name, code)
          usedWeight -= weight
          pump()
        })
      }
      if (!pending.length && usedWeight === 0) resolveAll()
    }
    pump()
  })

  const failed = queue.filter(suite => results.get(suite.name) !== 0)
  const summary = queue.map(suite => `${suite.name}=${results.get(suite.name) === 0 ? 'ok' : `falhou(${results.get(suite.name)})`}`)
  if (skipped.length) summary.push(...skipped.map(suite => `${suite.name}=skip(sem UDP)`))
  console.log(`[test:all] ${queue.length - failed.length}/${queue.length} suítes ok${skipped.length ? `, ${skipped.length} skip` : ''}: ${summary.join(' ')}`)
  return failed.length ? results.get(failed[0].name) : 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runSuites()
}
