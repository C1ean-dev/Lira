import React, { useEffect, useRef } from 'react'
import { LogOut, X, AlertTriangle } from 'lucide-react'
import { Button } from './ui/Button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/Dialog'

interface ConfirmModalProps {
  isOpen: boolean
  title?: string
  message?: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'primary'
  confirmVariant?: 'danger' | 'warning' | 'primary'
  icon?: 'logout' | 'alert'
  onConfirm: () => void
  onCancel: () => void
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title = 'Sair do Espaço?',
  message = 'Você será desconectado da sessão atual, suas transmissões de áudio/vídeo serão encerradas e você retornará ao lobby inicial.',
  confirmText = 'Sim, Desconectar',
  cancelText = 'Cancelar',
  variant,
  confirmVariant = 'danger',
  icon = 'alert',
  onConfirm,
  onCancel,
}) => {
  const activeVariant = variant || confirmVariant
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        onConfirm()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onConfirm])

  if (!isOpen) return null

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onCancel() }}>
      <DialogContent
        ref={contentRef}
        hideCloseButton
        aria-labelledby="confirm-modal-title"
        overlayClassName="z-[110] bg-lira-ground/80"
        className="z-[110] max-w-md overflow-hidden p-5 space-y-4 text-lira-ink"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          contentRef.current?.focus()
        }}
      >
        <div className="flex items-start justify-between pb-3 border-b border-dashed border-lira-quiet">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-[8px] flex items-center justify-center border shrink-0 ${
                activeVariant === 'danger'
                  ? 'bg-lira-error/15 border-lira-error/40 text-lira-error'
                  : activeVariant === 'warning'
                  ? 'bg-lira-amber/15 border-lira-amber/40 text-lira-amber'
                  : 'bg-lira-surface border-lira-rule text-lira-accent'
              }`}
            >
              {icon === 'logout' ? (
                <LogOut className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>

            <div>
              <DialogTitle
                id="confirm-modal-title"
                className="font-display text-lg font-bold text-lira-accent leading-tight"
              >
                {title}
              </DialogTitle>
              <p className="text-[11px] font-mono text-lira-muted mt-0.5">Confirmação de Ação</p>
            </div>
          </div>

          <Button
            variant="icon"
            size="icon"
            onClick={onCancel}
            aria-label="Fechar"
            className="h-8 w-8"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-3.5 bg-lira-ground border border-lira-quiet rounded-[8px]">
          <DialogDescription className="text-xs font-mono text-lira-ink leading-relaxed">
            {message}
          </DialogDescription>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-dashed border-lira-quiet">
          <Button variant="quiet" size="md" onClick={onCancel}>
            {cancelText}
          </Button>

          <Button
            variant={activeVariant === 'danger' ? 'destructive' : 'primary'}
            size="md"
            onClick={onConfirm}
          >
            {icon === 'logout' && <LogOut className="w-3.5 h-3.5" />}
            <span>{confirmText}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
