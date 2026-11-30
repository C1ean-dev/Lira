// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MaintenanceTab } from '../../components/settings/MaintenanceTab'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('restores the displayed version only after an explicit confirmation', async () => {
  const restoreUpdateBackup = vi.fn().mockResolvedValue(true)
  vi.stubGlobal('electronAPI', {
    getUpdateBackup: vi.fn().mockResolvedValue({ supported: true, exists: true, busy: false, version: '1.1.217' }),
    restoreUpdateBackup,
  })
  render(<MaintenanceTab />)

  const restoreButton = await screen.findByRole('button', { name: 'Restaurar versão anterior' })
  expect(screen.getByText(/v1.1.217/)).toBeTruthy()
  fireEvent.click(restoreButton)
  expect(restoreUpdateBackup).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.queryByRole('button', { name: 'Confirmar restauração' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Restaurar versão anterior' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar restauração' }))
  await waitFor(() => expect(restoreUpdateBackup).toHaveBeenCalledExactlyOnceWith('1.1.217'))
})

it('clears backups only after confirmation and removes the restore action on success', async () => {
  const clearUpdateBackups = vi.fn().mockResolvedValue(true)
  vi.stubGlobal('electronAPI', {
    getUpdateBackup: vi.fn().mockResolvedValue({ supported: true, exists: true, busy: false, version: '1.1.217' }),
    clearUpdateBackups,
  })
  render(<MaintenanceTab />)

  fireEvent.click(await screen.findByRole('button', { name: 'Limpar backups' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(clearUpdateBackups).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Limpar backups' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar limpeza' }))
  expect(await screen.findByText('Backups de atualização removidos.')).toBeTruthy()
  expect(clearUpdateBackups).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: 'Restaurar versão anterior' })).toBeNull()
})

it('shows availability without a restore action when running in a browser', () => {
  vi.stubGlobal('electronAPI', undefined)
  render(<MaintenanceTab />)

  expect(screen.getByRole('status').textContent).toContain('aplicativo instalado no Windows')
  expect(screen.queryByRole('button', { name: 'Restaurar versão anterior' })).toBeNull()
})
