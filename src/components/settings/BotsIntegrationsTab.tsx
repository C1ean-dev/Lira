import React, { useState } from 'react'
import { Bot, CheckCircle2, MessageSquare, Plus, Shield, Trash2, AlertCircle } from 'lucide-react'
import { ROOM_BOTS } from '../../services/bots/botRegistry'
import { addRoomBot, canManageRoomBots, getBotChannel, removeRoomBot } from '../../services/roomBotsService'
import { useChatStore } from '../../store/useChatStore'
import { useGameStore } from '../../store/useGameStore'

interface Props {
  onOpenBotChannel?: (channelId: string) => void
}

export const BotsIntegrationsTab: React.FC<Props> = ({ onOpenBotChannel }) => {
  const channels = useChatStore((s) => s.channels)
  const roomId = useGameStore((s) => s.roomId)
  const isOwner = useGameStore((s) => s.isOwner)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)

  const canManage = canManageRoomBots()

  if (ROOM_BOTS.length === 0) {
    return <p className="text-sm text-lira-muted">O DigiBot fica em Meus Digimons, no menu lateral.</p>
  }

  const handleInstall = (botId: string) => {
    setFeedbackError(null)
    const result = addRoomBot(botId)
    if (!result.ok) {
      setFeedbackError(result.error)
    }
  }

  const handleRemove = (botId: string) => {
    setFeedbackError(null)
    if (!removeRoomBot(botId)) {
      setFeedbackError('Não foi possível remover o bot do espaço.')
    }
  }

  return (
    <div className="space-y-5 text-lira-ink font-mono select-none pb-4">
      <div className="flex items-start gap-3 p-3.5 rounded-[12px] bg-lira-surface/60 border border-dashed border-lira-rule text-xs">
        <Shield className="w-4 h-4 shrink-0 text-lira-accent mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold text-lira-ink">Permissões isoladas por canal</div>
          <div className="text-[11px] text-lira-muted leading-relaxed">
            Ao adicionar um bot ao espaço, o Lira cria automaticamente uma sala dedicada com o nome dele. O bot atua e lê mensagens apenas dentro daquele canal.
          </div>
        </div>
      </div>

      {!roomId ? (
        <div className="flex items-center gap-3 p-3.5 rounded-[12px] bg-lira-amber/10 border border-dashed border-lira-amber/40 text-lira-amber text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Entre ou crie um espaço para adicionar ou remover bots da sala.</span>
        </div>
      ) : !isOwner ? (
        <div className="flex items-center gap-3 p-3.5 rounded-[12px] bg-lira-amber/10 border border-dashed border-lira-amber/40 text-lira-amber text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Apenas o dono do espaço pode adicionar ou remover bots e integrações.</span>
        </div>
      ) : null}

      {feedbackError && (
        <div className="flex items-center gap-2 p-3 rounded-[10px] bg-lira-error/15 border border-lira-error/40 text-lira-error text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{feedbackError}</span>
        </div>
      )}

      <div className="space-y-3">
        {ROOM_BOTS.map((bot) => {
          const botChannel = getBotChannel(bot.id, channels)
          const installed = !!botChannel

          return (
            <div
              key={bot.id}
              className="p-4 rounded-[12px] bg-lira-ground border border-dashed border-lira-rule/70 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-[10px] bg-lira-surface border border-lira-rule flex items-center justify-center shrink-0"
                    style={{ color: bot.accentColor }}
                  >
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-lira-ink">{bot.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-lira-amber/15 text-lira-amber border border-lira-amber/40 font-bold">
                        BOT
                      </span>
                      {installed ? (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-lira-online/15 text-lira-online border border-lira-online/40">
                          <CheckCircle2 className="w-3 h-3" />
                          Ativo em #{botChannel.name}
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-lira-surface text-lira-muted border border-lira-rule">
                          Desativado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-lira-muted leading-relaxed">{bot.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {installed && botChannel && onOpenBotChannel && (
                    <button
                      type="button"
                      onClick={() => onOpenBotChannel(botChannel.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-lira-rule bg-lira-surface hover:border-lira-accent text-xs font-bold text-lira-ink hover:text-lira-accent transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Abrir #{botChannel.name}</span>
                    </button>
                  )}

                  {installed ? (
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleRemove(bot.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-lira-error/40 bg-lira-error/15 hover:bg-lira-error/25 text-xs font-bold text-lira-error transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remover bot</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleInstall(bot.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-lira-accent bg-lira-accent hover:bg-lira-ink hover:border-lira-ink text-xs font-bold text-lira-ground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar bot</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-dashed border-lira-rule/50 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-lira-muted mr-1">Comandos principais:</span>
                {bot.commands.slice(0, 7).map((cmd) => (
                  <code
                    key={cmd.name}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-lira-surface border border-lira-quiet text-lira-ink"
                  >
                    /{cmd.name}
                  </code>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
