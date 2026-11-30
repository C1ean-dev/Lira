import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { readChunks } from '../helpers/pngFixtures'

it.each(['generate-icons.js', 'generate-lira-icons.js'])('writes valid PNG checksums with %s', script => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lira-generated-icon-'))
  try {
    const scriptDir = path.join(temp, 'app', 'scripts')
    fs.mkdirSync(scriptDir, { recursive: true })
    if (script === 'generate-lira-icons.js') {
      for (const dir of ['drawable', 'drawable-v24', 'values', 'mipmap-anydpi-v26']) {
        fs.mkdirSync(path.join(temp, 'app', 'android/app/src/main/res', dir), { recursive: true })
      }
    }
    const entry = path.join(scriptDir, script.replace(/\.js$/, '.mjs'))
    fs.copyFileSync(path.join('scripts', script), entry)
    execFileSync(process.execPath, [entry])
    const chunks = readChunks(fs.readFileSync(path.join(temp, 'app/public/icon.png')))
    expect(chunks.map(chunk => chunk.type)).toEqual(['IHDR', 'IDAT', 'IEND'])
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
})
