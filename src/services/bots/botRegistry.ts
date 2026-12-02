import type { Channel } from '../../types/chat'
import { DIGIBOT_CHANNEL_ID, DIGIBOT_ID } from '../../utils/roomChannels'

export interface LiraBotCommand {
  name: string
  aliases?: string[]
  usage: string
  description: string
  requiresArg?: boolean
}

export interface LiraBotDefinition {
  id: string
  name: string
  mentionHandle: string
  channelId: string
  channelName: string
  description: string
  accentColor: string
  commands: LiraBotCommand[]
}

export const DIGIBOT: LiraBotDefinition = {
  id: DIGIBOT_ID,
  name: 'DigiBot',
  mentionHandle: 'DigiBot',
  channelId: DIGIBOT_CHANNEL_ID,
  channelName: 'digibot',
  description: 'Bot nativo de Digimon: capture Digimons selvagens, treine XP, digievolua e dispute a DigiDex com a sala.',
  accentColor: '#f59f00',
  commands: [
    {
      name: 'battle',
      aliases: ['batalhar', 'lutar', 'batalha', 'intercept', 'confrontar', 'scan', 'catch', 'c', 'capturar'],
      usage: '/battle [attack|special|defend|switch <n>|flee]',
      description: 'Batalha por turnos com seu time contra a anomalia digital ativa para ganhar Bits, XP e catalisadores',
    },
    {
      name: 'hint',
      aliases: ['h', 'dica'],
      usage: '/hint',
      description: 'Mostra uma dica tática de atributo da Anomalia Digital atual',
    },
    {
      name: 'anomaly',
      aliases: ['invasao', 'spawn', 'invocar'],
      usage: '/anomaly',
      description: 'Detecta uma nova Anomalia Digital no canal para batalhar com seu time (dá Bits, XP e catalisadores)',
    },
    {
      name: 'hatch',
      aliases: ['chocar', 'ovo'],
      usage: '/hatch [digitama_classic|digitama_rookie]',
      description: 'Choca um DigiTama da mochila para criar um novo parceiro (limite de 5)',
    },
    {
      name: 'digimon',
      aliases: ['d', 'dg', 'time'],
      usage: '/digimon [página ou filtro]',
      description: 'Lista os parceiros do seu Digivice (máximo 5)',
    },
    {
      name: 'info',
      aliases: ['i'],
      usage: '/info [número]',
      description: 'Exibe estágio, emoções, vínculo, estresse, dados e tendência evolutiva do Digimon',
    },
    {
      name: 'select',
      aliases: ['s'],
      usage: '/select <número>',
      description: 'Seleciona um Digimon da sua equipe para ganhar XP em chamada e digievoluir',
      requiresArg: true,
    },
    {
      name: 'tree',
      aliases: ['evo', 'teia'],
      usage: '/tree [espécie]',
      description: 'Mostra a teia ramificada de evoluções, condições e tendência atual',
    },
    {
      name: 'care',
      aliases: ['cuidar'],
      usage: '/care [alimentar [elemento]|descansar|carinho]',
      description: 'Cuida do Digimon selecionado (cooldown 5m; alimentar usa comida elemental da loja; descansar trava por 5m)',
    },
    {
      name: 'train',
      aliases: ['treinar'],
      usage: '/train <hp|atk|def|spa|spd|spe>',
      description: 'Consome 1 carga de nível para treinar um atributo (+30 Estresse, 0 XP, teto por IV + ABI×2)',
    },
    {
      name: 'event',
      aliases: ['evento'],
      usage: '/event [1|2|3]',
      description: 'Dispara ou responde um micro-evento interativo que molda a personalidade do seu Digimon',
    },
    {
      name: 'shop',
      aliases: ['loja'],
      usage: '/shop',
      description: 'Mostra a loja de Digi-Ovos, comidas elementais, Chips, Brasões e frutas usando seus Bits',
    },
    {
      name: 'buy',
      aliases: ['comprar'],
      usage: '/buy <item>',
      description: 'Compra um catalisador ou item na loja do DigiBot',
      requiresArg: true,
    },
    {
      name: 'catalyst',
      aliases: ['item', 'catalisador'],
      usage: '/catalyst [item|remover]',
      description: 'Equipa ou usa um catalisador/item no Digimon selecionado para interferir na evolução',
    },
    {
      name: 'dedigivolve',
      aliases: ['regredir'],
      usage: '/dedigivolve',
      description: 'Regride seu Digimon 1 estágio ganhando +5 ABI (Sincronia) para explorar outro ramo da teia',
    },
    {
      name: 'digidex',
      aliases: ['dex'],
      usage: '/digidex [página ou nome]',
      description: 'Consulta sua DigiDex com espécies clássicas do Mundo Digital',
    },
    {
      name: 'start',
      usage: '/start',
      description: 'Mostra os Digimons iniciais disponíveis para visualizar antes de escolher',
    },
    {
      name: 'preview',
      aliases: ['ver'],
      usage: '/preview <nome>',
      description: 'Mostra imagem, atributos e digievoluções de um Digimon sem escolhê-lo',
      requiresArg: true,
    },
    {
      name: 'pick',
      usage: '/pick <agumon|gabumon|patamon|veemon>',
      description: 'Confirma e escolhe seu Digimon parceiro inicial',
      requiresArg: true,
    },
    {
      name: 'nickname',
      aliases: ['nick'],
      usage: '/nickname <apelido|reset>',
      description: 'Define ou remove o apelido do Digimon selecionado',
      requiresArg: true,
    },
    {
      name: 'release',
      usage: '/release <número>',
      description: 'Libera um Digimon da sua equipe e recebe Bits',
      requiresArg: true,
    },
    {
      name: 'ranking',
      aliases: ['top'],
      usage: '/ranking',
      description: 'Mostra o placar dos Digiescolhidos da sala',
    },
    {
      name: 'help',
      aliases: ['ajuda'],
      usage: '/help',
      description: 'Exibe a ajuda e todos os comandos do DigiBot',
    },
    {
      name: 'digihelp',
      aliases: ['regras', 'rules', 'guia'],
      usage: '/digihelp',
      description: 'Exibe o guia completo com as regras de evolução, chamadas, estresse, DigiTamas e anomalias',
    },
  ],
}

export const ROOM_BOTS: LiraBotDefinition[] = [DIGIBOT]

export function getBotDefinition(botId: string | undefined): LiraBotDefinition | undefined {
  if (!botId) return undefined
  return ROOM_BOTS.find((bot) => bot.id === botId)
}

export function getBotByChannel(channel: Channel | undefined): LiraBotDefinition | undefined {
  if (!channel || channel.type !== 'bot' || !channel.botId) return undefined
  return getBotDefinition(channel.botId)
}
