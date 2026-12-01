// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const petMocks = vi.hoisted(() => ({
  key: '',
  setRoomPetApiKey: vi.fn((_roomId: string, next: string) => {
    petMocks.key = next
  }),
}))

vi.mock('../../services/petApiKey', () => ({
  getRoomPetApiKey: () => petMocks.key,
  setRoomPetApiKey: petMocks.setRoomPetApiKey,
}))

import { ConfirmModal } from '../../components/ConfirmModal'
import { UpdateModal } from '../../components/UpdateModal'
import { ReportIssueModal } from '../../components/ReportIssueModal'
import { SafetyNumberModal } from '../../components/security/SafetyNumberModal'
import { ImageCropModal } from '../../components/common/ImageCropModal'
import { PetApiSettings } from '../../components/pets/PetApiSettings'
import { useSecurityStore } from '../../store/useSecurityStore'

beforeAll(() => {
  if (!window.PointerEvent) window.PointerEvent = MouseEvent as typeof PointerEvent
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

beforeEach(() => {
  petMocks.key = ''
  petMocks.setRoomPetApiKey.mockClear()
  useSecurityStore.getState().reset()
})

afterEach(() => {
  cleanup()
  useSecurityStore.getState().reset()
})

const sampleUpdateInfo = {
  hasUpdate: true,
  currentVersion: '1.1.217',
  latestVersion: 'v1.1.218',
  releaseName: 'Lira v1.1.218',
  releaseNotes: 'Melhorias de interface',
  downloadUrl: null,
  releaseUrl: 'https://github.com/C1ean-dev/Lira/releases/tag/v1.1.218',
}

describe('Dialogs Batch A jsdom integration', () => {
  describe('ConfirmModal', () => {
    it('mounts into document.body via portal and handles Enter, Escape, and Cancel button', async () => {
      const user = userEvent.setup()
      const onConfirm = vi.fn()
      const onCancel = vi.fn()

      render(
        <div data-testid="confirm-root">
          <ConfirmModal
            isOpen
            title="Confirmar saída"
            message="Deseja mesmo sair?"
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
        </div>
      )

      const root = screen.getByTestId('confirm-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Enter}')
      expect(onConfirm).toHaveBeenCalledTimes(1)

      await user.keyboard('{Escape}')
      expect(onCancel).toHaveBeenCalledTimes(1)

      onCancel.mockClear()
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))
      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })

  describe('UpdateModal', () => {
    it('mounts into document.body via portal, closes on Escape and Lembrar Mais Tarde, and blocks Escape when installing', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      const { rerender } = render(
        <div data-testid="update-root">
          <UpdateModal updateInfo={sampleUpdateInfo} isOpen onClose={onClose} status="ready" />
        </div>
      )

      const root = screen.getByTestId('update-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)
      expect(screen.getByText('Nova Atualização Disponível!')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledWith(true)

      onClose.mockClear()
      await user.click(screen.getByRole('button', { name: 'Lembrar Mais Tarde' }))
      expect(onClose).toHaveBeenCalledWith(true)

      onClose.mockClear()
      rerender(
        <div data-testid="update-root">
          <UpdateModal updateInfo={sampleUpdateInfo} isOpen onClose={onClose} status="installing" />
        </div>
      )
      await user.keyboard('{Escape}')
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe('ReportIssueModal', () => {
    it('mounts into document.body via portal with accessible title and closes on Escape and Cancelar', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      render(
        <div data-testid="report-root">
          <ReportIssueModal isOpen onClose={onClose} />
        </div>
      )

      const root = screen.getByTestId('report-root')
      const dialog = screen.getByRole('dialog', { name: 'Reportar problema' })
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)

      onClose.mockClear()
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('SafetyNumberModal', () => {
    it('mounts into document.body via portal and closes inspectionTarget on Escape', async () => {
      const user = userEvent.setup()
      useSecurityStore.getState().openInspection({ peerId: 'peer-1', displayName: 'Alice' })

      render(
        <div data-testid="safety-root">
          <SafetyNumberModal />
        </div>
      )

      const root = screen.getByTestId('safety-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Escape}')
      expect(useSecurityStore.getState().inspectionTarget).toBeNull()
    })
  })

  describe('ImageCropModal', () => {
    it('mounts into document.body via portal and calls onCancel on Escape and Cancelar', async () => {
      const user = userEvent.setup()
      const onCancel = vi.fn()

      render(
        <div data-testid="crop-root">
          <ImageCropModal
            isOpen
            imageSrc="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
            onCropComplete={vi.fn()}
            onCancel={onCancel}
          />
        </div>
      )

      const root = screen.getByTestId('crop-root')
      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)
      expect(screen.getByText('Recortar Foto de Perfil')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(onCancel).toHaveBeenCalledTimes(1)

      onCancel.mockClear()
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))
      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })

  describe('PetApiSettings', () => {
    it('opens in document.body via portal, closes on Escape, and saves key on submit', async () => {
      const user = userEvent.setup()

      render(
        <div data-testid="pet-root">
          <PetApiSettings roomId="room-1" />
        </div>
      )

      const root = screen.getByTestId('pet-root')
      await user.click(screen.getByRole('button', { name: /Pet IA/i }))

      const dialog = screen.getByRole('dialog')
      expect(document.body.contains(dialog)).toBe(true)
      expect(root.contains(dialog)).toBe(false)

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).toBeNull()

      await user.click(screen.getByRole('button', { name: /Pet IA/i }))
      await user.type(screen.getByLabelText('Chave OpenRouter'), 'sk-test-123')
      await user.click(screen.getByRole('button', { name: 'Salvar chave' }))

      expect(petMocks.setRoomPetApiKey).toHaveBeenCalledWith('room-1', 'sk-test-123')
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
