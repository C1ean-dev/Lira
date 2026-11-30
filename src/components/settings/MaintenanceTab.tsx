import { useEffect, useState } from 'react'
import { FolderOpen, History } from 'lucide-react'
import { flushPendingSpaceSaves } from '../../store/useSavedSpacesStore'
import { useUpdateStore } from '../../store/useUpdateStore'
import { Button } from '../ui'

type BackupStatus = Awaited<ReturnType<NonNullable<Window['electronAPI']>['getUpdateBackup']>>
type BackupAction = 'restore' | 'clear'

export function MaintenanceTab() {
  const api = window.electronAPI
  const updateBusy = useUpdateStore((s) => s.status === 'downloading' || s.status === 'installing')
  const [backup, setBackup] = useState<BackupStatus | 'loading' | 'error'>('loading')
  const [confirmation, setConfirmation] = useState<BackupAction | null>(null)
  const [running, setRunning] = useState<BackupAction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cleared, setCleared] = useState(false)
  const [logsFailed, setLogsFailed] = useState(false)

  useEffect(() => {
    let active = true
    if (!api?.getUpdateBackup) {
      setBackup({ supported: false })
      return
    }
    api.getUpdateBackup().then(
      (status) => { if (active) setBackup(status) },
      () => { if (active) setBackup('error') },
    )
    return () => { active = false }
  }, [api, updateBusy])

  const status = typeof backup === 'object' && backup.supported ? backup : null
  const version = status?.version
  const versionLabel = version && (version.startsWith('v') ? version : `v${version}`)
  const busy = updateBusy || status?.busy === true

  async function confirmBackupAction() {
    if (!api || !confirmation || busy || running) return
    const action = confirmation
    setConfirmation(null)
    setRunning(action)
    setError(null)

    try {
      if (action === 'restore' && version) {
        await flushPendingSpaceSaves()
        if (await api.restoreUpdateBackup(version)) return
      } else if (action === 'clear' && status?.exists && await api.clearUpdateBackups()) {
        setBackup({ supported: true, exists: false, busy: false, version: null })
        setCleared(true)
        setRunning(null)
        return
      }
    } catch {}
    setError(action === 'clear'
      ? 'Não foi possível limpar os backups. Tente novamente.'
      : 'Não foi possível iniciar a restauração. Tente novamente.')
    setRunning(null)
  }

  async function openLogs() {
    try {
      setLogsFailed(!(await api?.openLogsFolder()))
    } catch {
      setLogsFailed(true)
    }
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-[8px] border border-lira-rule bg-lira-surface/50 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-lira-ink">
          <History className="h-4 w-4 shrink-0 text-lira-accent" aria-hidden="true" />
          Backup de atualização
        </h3>
        <p role="status" className="text-xs leading-relaxed text-lira-muted">
          {backup === 'loading' && 'Verificando o backup disponível…'}
          {backup === 'error' && 'Não foi possível consultar o backup.'}
          {typeof backup === 'object' && !backup.supported && 'O gerenciamento de backups está disponível no aplicativo instalado no Windows.'}
          {status && !busy && !version && (status.exists
            ? 'Há um backup de atualização sem versão disponível para restaurar.'
            : cleared ? 'Backups de atualização removidos.' : 'Nenhum backup de atualização encontrado.')}
          {busy && status && 'Aguarde a conclusão da atualização ou da recuperação.'}
          {!busy && version && `Versão disponível para restaurar ${versionLabel}.`}
        </p>
        {confirmation ? (
          <div className="space-y-3 rounded-[8px] border border-lira-rule p-3">
            <p className="text-xs leading-relaxed text-lira-ink">
              {confirmation === 'clear'
                ? 'O backup de atualização será apagado permanentemente. A versão anterior ficará indisponível para restauração. Seus mapas e dados atuais serão mantidos.'
                : `O Lira vai fechar e reabrir na versão ${versionLabel}. Seus mapas e dados locais serão mantidos. Se a atualização automática estiver ativa, o Lira poderá atualizar novamente ao iniciar o Windows.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="quiet" size="sm" onClick={() => setConfirmation(null)}>Cancelar</Button>
              <Button variant="danger" size="sm" disabled={busy} onClick={confirmBackupAction}>
                {confirmation === 'clear' ? 'Confirmar limpeza' : 'Confirmar restauração'}
              </Button>
            </div>
          </div>
        ) : status && (
          <div className="flex flex-wrap gap-2">
            {version && (
              <Button variant="quiet" size="sm" disabled={busy || running !== null} onClick={() => setConfirmation('restore')}>
                {running === 'restore' ? 'Iniciando restauração…' : 'Restaurar versão anterior'}
              </Button>
            )}
            <Button
              variant="quiet"
              size="sm"
              disabled={busy || !status.exists || !api?.clearUpdateBackups || running !== null}
              onClick={() => setConfirmation('clear')}
            >
              {running === 'clear' ? 'Limpando backups…' : 'Limpar backups'}
            </Button>
          </div>
        )}
        {error && <p role="alert" className="text-xs text-lira-error">{error}</p>}
      </section>
      {api?.openLogsFolder && (
        <section className="space-y-3 rounded-[8px] border border-lira-rule bg-lira-surface/50 p-4">
          <h3 className="text-sm font-bold text-lira-ink">Diagnóstico</h3>
          <Button variant="quiet" size="sm" onClick={openLogs}>
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            Abrir pasta de logs
          </Button>
          {logsFailed && <p role="alert" className="text-xs text-lira-error">Não foi possível abrir a pasta de logs.</p>}
        </section>
      )}
    </div>
  )
}
