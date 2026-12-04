import type { Channel } from '../types/chat'
import { getBotByChannel, type LiraBotDefinition } from '../services/bots/botRegistry'

export interface SlashCommandCandidate {
  name: string
  aliases?: string[]
  usage: string
  description: string
  source: 'chat' | 'bot'
  botName?: string
  requiresArg?: boolean
}

export interface SlashCommandQuery {
  start: number
  end: number
  query: string
}

const GENERAL_CHAT_COMMANDS: SlashCommandCandidate[] = [
  {
    name: 'spotify',
    aliases: ['musica'],
    usage: '/spotify <música | status | jam | dj>',
    description: 'Busca faixa, compartilha status ou controla o Modo DJ do Spotify',
    source: 'chat',
    requiresArg: true,
  },
  {
    name: 'tts',
    usage: '/tts <texto>',
    description: 'Lê a mensagem em voz alta na chamada da zona atual',
    source: 'chat',
    requiresArg: true,
  },
]

export function findSlashCommandQuery(text: string, caret: number): SlashCommandQuery | null {
  const before = text.slice(0, caret)
  const match = /^\/([^\s/]{0,40})$/u.exec(before)
  if (!match) return null
  return { start: 0, end: caret, query: match[1] }
}

export function getAvailableSlashCommands(channel: Channel | undefined): SlashCommandCandidate[] {
  const chatCommands = GENERAL_CHAT_COMMANDS.filter((cmd) => (cmd.name === 'tts' ? channel?.type !== 'dm' : true))
  const bot = getBotByChannel(channel)
  return bot ? [...getBotSlashCommands(bot), ...chatCommands] : chatCommands
}

export function getBotSlashCommands(bot: LiraBotDefinition): SlashCommandCandidate[] {
  return bot.commands.map((cmd) => ({
    name: cmd.name,
    aliases: cmd.aliases,
    usage: cmd.usage,
    description: cmd.description,
    source: 'bot',
    botName: bot.name,
    requiresArg: cmd.requiresArg,
  }))
}

function commandMatchScore(cmd: SlashCommandCandidate, normalized: string): number {
  const name = cmd.name.toLowerCase()
  const aliases = (cmd.aliases ?? []).map((a) => a.toLowerCase())

  if (name === normalized) return 0
  if (name.startsWith(normalized)) return 1
  if (aliases.some((a) => a === normalized)) return 2
  if (aliases.some((a) => a.startsWith(normalized))) return 3
  if (name.includes(normalized)) return 4
  if (aliases.some((a) => a.includes(normalized))) return 5
  if (cmd.description.toLowerCase().includes(normalized)) return 6
  return -1
}

export function filterSlashCommands(commands: SlashCommandCandidate[], query: string): SlashCommandCandidate[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return commands
  return commands
    .map((cmd, index) => ({ cmd, index, score: commandMatchScore(cmd, normalized) }))
    .filter((entry) => entry.score !== -1)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((entry) => entry.cmd)
}

export function applySlashCommand(
  text: string,
  query: Pick<SlashCommandQuery, 'start' | 'end'>,
  command: Pick<SlashCommandCandidate, 'name'>
): { text: string; caret: number } {
  const token = `/${command.name}`
  const suffix = text.slice(query.end)
  const needsSpace = suffix.length === 0 || !/^\s/.test(suffix)
  const inserted = token + (needsSpace ? ' ' : '')
  const next = text.slice(0, query.start) + inserted + suffix
  return {
    text: next,
    caret: query.start + inserted.length,
  }
}
