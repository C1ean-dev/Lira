import { describe, expect, it } from 'vitest'
import {
  applySlashCommand,
  filterSlashCommands,
  findSlashCommandQuery,
  getAvailableSlashCommands,
  getBotSlashCommands,
} from '../../utils/chatCommands'
import { DIGIBOT } from '../../services/bots/botRegistry'
import type { Channel } from '../../types/chat'

const generalChannel: Channel = { id: 'general', name: 'general', type: 'general', unreadCount: 0 }
const dmChannel: Channel = { id: 'dm-a-b', name: 'Bob', type: 'dm', unreadCount: 0, recipientId: 'b' }
const digibotChannel: Channel = {
  id: 'bot-digibot',
  name: 'digibot',
  type: 'bot',
  botId: 'digibot',
  unreadCount: 0,
}

describe('chat slash commands', () => {
  it('detects slash command query only at the start before the first space', () => {
    expect(findSlashCommandQuery('/', 1)).toEqual({ start: 0, end: 1, query: '' })
    expect(findSlashCommandQuery('/cat', 4)).toEqual({ start: 0, end: 4, query: 'cat' })
    expect(findSlashCommandQuery('/catch agumon', 13)).toBeNull()
    expect(findSlashCommandQuery('oi /catch', 9)).toBeNull()
  })

  it('scopes DigiBot commands to the personal panel', () => {
    const generalCmds = getAvailableSlashCommands(generalChannel).map((c) => c.name)
    expect(generalCmds).toEqual(['spotify', 'tts'])

    const dmCmds = getAvailableSlashCommands(dmChannel).map((c) => c.name)
    expect(dmCmds).toEqual(['spotify'])

    expect(getAvailableSlashCommands(digibotChannel).map(c => c.name)).toEqual(generalCmds)
    const botCmds = getBotSlashCommands(DIGIBOT).map((c) => c.name)
    expect(botCmds).toContain('battle')
    expect(botCmds).toContain('hint')
    expect(botCmds).toContain('anomaly')
    expect(botCmds).toContain('hatch')
    expect(botCmds).toContain('digidex')
    expect(botCmds).toContain('digihelp')
  })

  it('filters commands by name, alias, and description, ranking command matches first', () => {
    const commands = getBotSlashCommands(DIGIBOT)
    expect(filterSlashCommands(commands, 'catch').map((c) => c.name)).toEqual(['battle'])
    expect(filterSlashCommands(commands, 'intercept').map((c) => c.name)).toEqual(['battle'])
    expect(filterSlashCommands(commands, 'hat').map((c) => c.name)).toEqual(['hatch'])
    expect(filterSlashCommands(commands, 'dex').map((c) => c.name)).toContain('digidex')
    expect(filterSlashCommands(commands, 'regras').map((c) => c.name)).toEqual(['digihelp'])
    expect(filterSlashCommands(commands, 'musica')).toEqual([])

    const digiResults = filterSlashCommands(commands, 'digi').map((c) => c.name)
    expect(digiResults.slice(0, 2)).toEqual(['digimon', 'digidex'])
    expect(digiResults).toContain('digihelp')
    expect(digiResults).toContain('anomaly')
  })

  it('applies the selected slash command and positions the caret after a space', () => {
    const query = findSlashCommandQuery('/ba', 3)!
    const applied = applySlashCommand('/ba', query, { name: 'battle' })
    expect(applied).toEqual({ text: '/battle ', caret: 8 })
  })
})
