import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
const buildTools = process.env.LIRA_ANDROID_TEST_BUILD_TOOLS || (sdk && path.join(sdk, 'build-tools', '37.0.0'))

describe('Android release signature verification', { skip: !buildTools || !sdk }, () => {
  const executable = process.platform === 'win32' ? 'aapt2.exe' : 'aapt2'
  const apksig = process.env.LIRA_ANDROID_TEST_APKSIG || path.join(buildTools, 'lib', 'apksigner.jar')
  const verifier = fileURLToPath(new URL('VerifyAndroidApk.java', import.meta.url))
  const password = 'test-fixture-only'
  const temporaryRoot = path.resolve(tmpdir())
  let directory
  let fingerprint

  const run = (program, args, options = {}) => execFileSync(program, args, { cwd: directory, ...options })
  const signer = (alias) => ['--ks', 'fixture.p12', '--ks-pass', `pass:${password}`, '--ks-key-alias', alias]
  const sign = (signed, ...options) => run('java', ['-jar', apksig, 'sign', ...signer('fixture'),
    '--out', signed, ...options, 'unsigned.apk'])
  const verify = (apk, expectedFingerprint = fingerprint) => {
    const result = spawnSync('java', ['-cp', apksig, verifier, apk, expectedFingerprint], { cwd: directory, encoding: 'utf8' })
    assert.ifError(result.error)
    return result
  }

  after(() => {
    if (directory) {
      assert.equal(path.dirname(directory), temporaryRoot)
      rmSync(directory, { recursive: true, force: true })
    }
  })

  before(() => {
    directory = mkdtempSync(path.join(temporaryRoot, 'lira-apk-test-'))

    writeFileSync(path.join(directory, 'AndroidManifest.xml'), `<manifest
      xmlns:android="http://schemas.android.com/apk/res/android" package="com.lira.app.mobile">
      <uses-sdk android:minSdkVersion="23" android:targetSdkVersion="35"/>
      <application android:label="Lira APK test fixture"/>
    </manifest>`)
    run(path.join(buildTools, executable), ['link', '-I', path.join(sdk, 'platforms', 'android-35', 'android.jar'),
      '--manifest', 'AndroidManifest.xml', '-o', 'unsigned.apk'])
    for (const alias of ['fixture', 'other']) {
      run('keytool', ['-genkeypair', '-keyalg', 'RSA', '-keysize', '2048', '-alias', alias, '-keystore', 'fixture.p12',
        '-storepass', password, '-dname', `CN=Lira APK Test ${alias}`], { stdio: 'pipe' })
    }
    const certificate = run('keytool', ['-exportcert', '-alias', 'fixture', '-keystore', 'fixture.p12', '-storepass', password])
    fingerprint = createHash('sha256').update(certificate).digest('hex')
    sign('release.apk')
    sign('release-v2.apk', '--v3-signing-enabled', 'false')
  })

  it('accepts the SHA-256 of the single signer of a v3 APK', () => {
    const result = verify('release.apk', fingerprint.toUpperCase())
    assert.equal(result.status, 0, result.stderr)
  })

  it('accepts the same certificate in a v1/v2 APK', () => {
    const result = verify('release-v2.apk')
    assert.equal(result.status, 0, result.stderr)
  })

  it('rejects a valid APK when the expected signing fingerprint differs', () => {
    const result = verify('release.apk', createHash('sha256').update('unrelated test certificate').digest('hex'))
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /APK signing certificate mismatch/)
  })

  it('rejects an unsigned APK', () => {
    const result = verify('unsigned.apk')
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /APK signature verification failed/)
  })

  it('rejects a signed APK with trailing bytes appended', () => {
    const original = readFileSync(path.join(directory, 'release.apk'))
    writeFileSync(path.join(directory, 'invalid.apk'), Buffer.concat([original, Buffer.from('invalid trailing data')]))
    const result = verify('invalid.apk')
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /APK signature verification failed/)
  })

  it('rejects an APK with multiple valid signers', () => {
    sign('multiple.apk', '--v3-signing-enabled', 'false', '--next-signer', ...signer('other'))
    const result = verify('multiple.apk')
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /Expected exactly one APK signing certificate/)
  })
})
