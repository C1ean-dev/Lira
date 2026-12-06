import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DOMParser, onWarningStopParsing, type Element } from '@xmldom/xmldom'
import { describe, expect, it } from 'vitest'

const ANDROID_NS = 'http://schemas.android.com/apk/res/android'
const ALL_BACKUP_DOMAINS = [
  'root',
  'file',
  'database',
  'sharedpref',
  'external',
  'device_root',
  'device_file',
  'device_database',
  'device_sharedpref',
] as const

const readAndroidMain = (file: string) => readFileSync(resolve('android/app/src/main', file), 'utf8')

function parseXml(xml: string): Element {
  const parser = new DOMParser({ onError: onWarningStopParsing })
  const root = parser.parseFromString(xml, 'application/xml').documentElement
  if (!root) {
    throw new Error('Missing XML documentElement')
  }
  return root
}

describe('Android manifest backup and transport hardening', () => {
  it('disables app backup and cleartext traffic in AndroidManifest.xml', () => {
    const manifest = parseXml(readAndroidMain('AndroidManifest.xml'))
    expect(manifest.tagName).toBe('manifest')

    const applications = Array.from(manifest.getElementsByTagName('application'))
    expect(applications).toHaveLength(1)

    const application = applications[0]
    expect(application.getAttributeNS(ANDROID_NS, 'allowBackup')).toBe('false')
    expect(application.getAttributeNS(ANDROID_NS, 'dataExtractionRules')).toBe('@xml/data_extraction_rules')
    expect(application.getAttributeNS(ANDROID_NS, 'usesCleartextTraffic')).toBe('false')
    expect(application.getAttributeNS(ANDROID_NS, 'networkSecurityConfig')).toBe('@xml/network_security_config')
  })

  it('excludes all app storage domains from cloud backup and device transfer', () => {
    const rulesRoot = parseXml(readAndroidMain('res/xml/data_extraction_rules.xml'))
    expect(rulesRoot.tagName).toBe('data-extraction-rules')

    for (const sectionTag of ['cloud-backup', 'device-transfer'] as const) {
      const sections = Array.from(rulesRoot.getElementsByTagName(sectionTag))
      expect(sections, sectionTag).toHaveLength(1)

      const section = sections[0]
      expect(Array.from(section.getElementsByTagName('include'))).toHaveLength(0)

      const excludedRules = Array.from(section.getElementsByTagName('exclude')).map((el) => ({
        domain: el.getAttribute('domain'),
        path: el.getAttribute('path'),
      }))
      for (const rule of excludedRules) {
        expect(rule.path, `${sectionTag} exclude path for ${rule.domain}`).toBe('.')
      }

      const domains = excludedRules.map((rule) => rule.domain)
      expect(new Set(domains).size, `${sectionTag} duplicate exclude domains`).toBe(domains.length)
      expect(new Set(domains), `${sectionTag} excluded domains`).toEqual(new Set(ALL_BACKUP_DOMAINS))
    }
  })
})
