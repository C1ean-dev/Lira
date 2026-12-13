import React from 'react'
import { ConfirmModal } from './ConfirmModal'
import { useGameStore } from '../store/useGameStore'

export interface FriendToRemove {
  key: string
  name: string
}

interface RemoveFriendConfirmModalProps {
  friendToRemove: FriendToRemove | null
  onClose: () => void
}

/**
 * Confirmação única para remover amigo (C3): todos os caminhos de UI
 * (perfil, estrela, menus do chat, aba Amigos) abrem este diálogo em vez
 * de remover direto. Cancelar preserva a amizade; confirmar remove.
 */
export const RemoveFriendConfirmModal: React.FC<RemoveFriendConfirmModalProps> = ({
  friendToRemove,
  onClose,
}) => {
  const removeFriend = useGameStore((s) => s.removeFriend)

  if (!friendToRemove) return null

  return (
    <ConfirmModal
      isOpen
      title={`Remover ${friendToRemove.name} dos amigos?`}
      message={`Tem certeza de que deseja remover ${friendToRemove.name} da sua lista de amigos?`}
      confirmText="Sim, Remover"
      cancelText="Cancelar"
      variant="danger"
      icon="alert"
      onCancel={onClose}
      onConfirm={() => {
        removeFriend(friendToRemove.key)
        onClose()
      }}
    />
  )
}
