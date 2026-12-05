import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = (file: string) => readFileSync(resolve('android/app/src/main', file), 'utf8')
const plugin = source('java/com/lira/app/AppUpdatePlugin.java')

describe('Android update trust boundary', () => {
  it('validates the release URL before connecting and checks every redirect', () => {
    expect(plugin).toMatch(/openDownload\(\s*context,\s*validateReleaseUrl\(downloadUrl\)\s*\)/)
    expect(plugin).toMatch(/UpdateTls\.openConnection\(\s*context,\s*url\s*\)/)
    expect(plugin).toContain('setInstanceFollowRedirects(false)')
    expect(plugin).toMatch(/url = validateRedirect\(new URL\(url, location\)\)/)
  })

  it('checks the installed package, current signing certificate and newer version before granting access', () => {
    const installer = plugin.slice(plugin.indexOf('private boolean triggerApkInstallation'))
    expect(installer.indexOf('verifyUpdate(context, apkFile')).toBeGreaterThan(-1)
    expect(installer.indexOf('verifyUpdate(context, apkFile')).toBeLessThan(installer.indexOf('FileProvider.getUriForFile'))
    expect(plugin).toContain('getPackageArchiveInfo')
    expect(plugin).toContain('getApkContentsSigners')
    expect(plugin).toMatch(/installed\.packageName\.equals\(candidate\.packageName\)/)
    expect(plugin).toMatch(/versionCode\(candidate\) <= versionCode\(installed\)/)
    expect(plugin).toMatch(/Arrays\.equals\(installedSigners, candidateSigners\)/)
  })

  it('shares only the private update subdirectory with the installer', () => {
    expect(plugin).not.toContain('getExternalCacheDir')
    expect(plugin).toContain('new File(context.getCacheDir(), "updates")')
    expect(source('res/xml/file_paths.xml').match(/<(?:[\w-]+)-path\b[^>]*>/g)).toEqual([
      '<cache-path name="updates" path="updates/" />',
    ])
  })
})
