import React, { useEffect, useRef, useState } from 'react'
import { useDigibotState } from '../../../hooks/useDigibotState'
import { DIGIBOT } from '../../../services/bots/botRegistry'
import { getCommandCooldown } from '../../../services/bots/digimonCooldowns'
import { runPersonalDigibotCommand, useDigibotActivity } from '../../../services/bots/digimonRuntime'
import { useGameStore } from '../../../store/useGameStore'
import type { ChatMessage } from '../../../types/chat'
import { filterSlashCommands, findSlashCommandQuery, getBotSlashCommands, type SlashCommandCandidate } from '../../../utils/chatCommands'
import { getPlayerUserId } from '../../../utils/userId'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input } from '../../ui'
import { BotEmbedCard, renderBotInlineFormatting } from '../BotEmbedCard'
import { CommandSuggestions } from '../CommandSuggestions'
import { DigibotRpgScreen } from './DigibotRpgScreen'
import { DigimonEvolutionGraphExplorer, type DigimonGraphTab } from './DigimonEvolutionGraphExplorer'

const EMPTY_ACTIVITY: ChatMessage[] = []
const PERSONAL_COMMANDS = getBotSlashCommands(DIGIBOT)
const VIEW_MODES = [
  { id: 'split', label: 'RPG + Chat' },
  { id: 'rpg', label: 'RPG' },
  { id: 'chat', label: 'Chat' },
  { id: 'graphs', label: 'Grafos' },
] as const
type ViewMode = typeof VIEW_MODES[number]['id']
const VIEW_MODE_KEY = 'lira_digibot_view_mode'

export function PersonalDigibotModal({ onClose }: { onClose: () => void }) {
  const localPlayer = useGameStore((s) => s.localPlayer)
  const userId = getPlayerUserId(localPlayer)
  const { state, version, tamer, selectedDigimon, isInCall, cooldowns } = useDigibotState()
  const activity = useDigibotActivity((s) => s[userId] ?? EMPTY_ACTIVITY)
  const [input, setInput] = useState('')
  const [commandIndex, setCommandIndex] = useState(0)
  const [hideSuggestions, setHideSuggestions] = useState(false)
  const [error, setError] = useState(false)
  const [image, setImage] = useState<{ url: string; name: string } | null>(null)
  const [initialGraphTab, setInitialGraphTab] = useState<DigimonGraphTab>('graph')
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = globalThis.localStorage?.getItem(VIEW_MODE_KEY)
      return VIEW_MODES.find((mode) => mode.id === saved)?.id ?? 'split'
    } catch {
      return 'split'
    }
  })
  const activityRef = useRef<HTMLDivElement>(null)
  const showChat = viewMode === 'split' || viewMode === 'chat'
  const showRpg = viewMode === 'split' || viewMode === 'rpg'
  const query = findSlashCommandQuery(input, input.length)
  const suggestions = showChat && query && !hideSuggestions ? filterSlashCommands(PERSONAL_COMMANDS, query.query) : []

  const chooseCommand = (command: SlashCommandCandidate) => setInput(`/${command.name} `)

  useEffect(() => {
    const pane = activityRef.current
    if (pane) pane.scrollTop = pane.scrollHeight
  }, [activity, viewMode])

  const execute = (command: string) => {
    setError(false)
    void runPersonalDigibotCommand(command).catch(() => setError(true))
  }

  const selectViewMode = (mode: ViewMode, graphTab: DigimonGraphTab = 'graph') => {
    setInitialGraphTab(graphTab)
    setViewMode(mode)
    try { globalThis.localStorage?.setItem(VIEW_MODE_KEY, mode) } catch {}
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className={`z-[125] flex w-[calc(100vw-1rem)] flex-col overflow-hidden p-0 font-mono ${
          viewMode === 'graphs'
            ? 'h-[min(94dvh,max(900px,70dvh))] max-w-[max(80rem,70vw)]'
            : 'h-[min(900px,94dvh)] max-w-5xl'
        }`}
        overlayClassName="z-[124]"
        onEscapeKeyDown={(event) => {
          if (!suggestions.length) return
          event.preventDefault()
          setHideSuggestions(true)
        }}
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-lira-rule px-4 py-3 pr-14">
          <DialogTitle>Meus Digimons</DialogTitle>
          <DialogDescription className="sr-only">
            Cuide dos seus parceiros, acompanhe seu progresso e explore os grafos de evolução em qualquer sala.
          </DialogDescription>
          <div role="group" aria-label="Visualização do DigiBot" className="flex flex-wrap gap-1">
            {VIEW_MODES.map((mode) => (
              <Button
                key={mode.id}
                type="button"
                size="sm"
                variant={viewMode === mode.id ? 'primary' : 'quiet'}
                aria-pressed={viewMode === mode.id}
                onClick={() => selectViewMode(mode.id)}
              >
                {mode.label}
              </Button>
            ))}
          </div>
        </header>
        {error && (
          <p role="alert" className="shrink-0 border-b border-lira-rule bg-lira-error/10 px-4 py-1.5 text-xs text-lira-error">
            Não foi possível executar o comando.
          </p>
        )}
        <div
          className={`grid min-h-0 flex-1 ${
            viewMode === 'split'
              ? 'grid-rows-[minmax(0,3fr)_minmax(0,2fr)] md:grid-cols-[3fr_2fr] md:grid-rows-1'
              : 'grid-cols-1 grid-rows-1'
          }`}
        >
          {showRpg && (
            <div className="min-h-0 min-w-0 overflow-y-auto border-b border-lira-rule bg-lira-ground/40 md:border-b-0 md:border-r">
              <DigibotRpgScreen
                state={state}
                version={version}
                tamer={tamer}
                selectedDigimon={selectedDigimon}
                isInCall={isInCall}
                cooldowns={cooldowns}
                playerName={localPlayer.name || 'Digiescolhido'}
                onExecuteCommand={execute}
                onImageClick={setImage}
                onOpenGraphs={(tab) => selectViewMode('graphs', tab)}
              />
            </div>
          )}
          {showChat && (
            <section aria-label="Chat do DigiBot" className="flex min-h-0 min-w-0 flex-col">
              <div ref={activityRef} role="log" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-xs">
                {activity.map((message) => (
                  <div key={message.id}>
                    {message.content && <p className="whitespace-pre-wrap">{renderBotInlineFormatting(message.content)}</p>}
                    {message.botEmbed && (
                      <BotEmbedCard
                        embed={message.botEmbed}
                        onAction={(action) => action.autoSubmit ? execute(action.command) : setInput(action.command)}
                        onImageClick={setImage}
                        getActionCooldown={(command) => getCommandCooldown(command, cooldowns)}
                      />
                    )}
                  </div>
                ))}
              </div>
              <form className="relative border-t border-lira-rule p-3" onSubmit={(event) => {
                event.preventDefault()
                if (!input.trim()) return
                execute(input)
                setInput('')
              }}>
                {suggestions.length > 0 && (
                  <div className="absolute bottom-full left-3 right-3">
                    <CommandSuggestions commands={suggestions} selectedIndex={commandIndex} onSelect={chooseCommand} />
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    aria-label="Comando do DigiBot"
                    placeholder="Digite /help"
                    maxLength={500}
                    value={input}
                    onChange={(event) => {
                      setInput(event.target.value)
                      setCommandIndex(0)
                      setHideSuggestions(false)
                    }}
                    onKeyDown={(event) => {
                      if (!suggestions.length) return
                      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        event.preventDefault()
                        const step = event.key === 'ArrowDown' ? 1 : -1
                        setCommandIndex((index) => (index + step + suggestions.length) % suggestions.length)
                      } else if (event.key === 'Tab') {
                        event.preventDefault()
                        chooseCommand(suggestions[commandIndex] ?? suggestions[0])
                      }
                    }}
                  />
                  <Button type="submit" disabled={!input.trim()}>Enviar</Button>
                </div>
              </form>
            </section>
          )}
          {viewMode === 'graphs' && (
            <section
              aria-label="Grafos de Evolução do DigiBot"
              className="flex min-h-0 min-w-0 flex-col overflow-hidden p-3"
            >
              <DigimonEvolutionGraphExplorer
                initialTab={initialGraphTab}
                initialSpeciesId={selectedDigimon?.speciesId}
                tamer={tamer}
              />
            </section>
          )}
        </div>
        {image && (
          <Dialog open onOpenChange={(open) => { if (!open) setImage(null) }}>
            <DialogContent
              aria-describedby={undefined}
              className="z-[127] w-[calc(100vw-1rem)] max-w-2xl"
              overlayClassName="z-[126]"
            >
              <DialogTitle className="pr-10">{image.name}</DialogTitle>
              <img src={image.url} alt={image.name} className="mx-auto mt-3 max-h-[70dvh] max-w-full object-contain" />
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  )
}
