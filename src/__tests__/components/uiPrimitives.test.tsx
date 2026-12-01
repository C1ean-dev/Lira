// @vitest-environment jsdom
import React, { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  PointMenu,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../components/ui'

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

afterEach(cleanup)

describe('UI primitives jsdom integration', () => {
  describe('Dialog', () => {
    it('renders into document.body via portal and closes via Escape and close button', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent>
            <DialogTitle>Confirmar ação</DialogTitle>
            <DialogDescription>Detalhes da ação</DialogDescription>
            <div>Conteúdo modal</div>
          </DialogContent>
        </Dialog>
      )

      const dialog = screen.getByRole('dialog')
      expect(dialog).toBeDefined()
      expect(document.body.contains(dialog)).toBe(true)
      expect(screen.getByText('Conteúdo modal')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(onOpenChange).toHaveBeenCalledWith(false)

      onOpenChange.mockClear()
      await user.click(screen.getByRole('button', { name: 'Fechar' }))
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('hides close button when hideCloseButton=true', () => {
      render(
        <Dialog open onOpenChange={vi.fn()}>
          <DialogContent hideCloseButton>
            <DialogTitle>Sem X</DialogTitle>
            <DialogDescription>Sem botão fechar</DialogDescription>
          </DialogContent>
        </Dialog>
      )

      expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
    })
  })

  describe('Popover', () => {
    it('opens on trigger click, closes on Escape, and restores focus to trigger', async () => {
      const user = userEvent.setup()

      render(
        <Popover>
          <PopoverTrigger asChild>
            <button type="button">Abrir popover</button>
          </PopoverTrigger>
          <PopoverContent>Painel flutuante</PopoverContent>
        </Popover>
      )

      const trigger = screen.getByRole('button', { name: 'Abrir popover' })
      expect(screen.queryByText('Painel flutuante')).toBeNull()

      await user.click(trigger)
      expect(await screen.findByText('Painel flutuante')).toBeDefined()

      await user.keyboard('{Escape}')
      expect(screen.queryByText('Painel flutuante')).toBeNull()
      expect(document.activeElement).toBe(trigger)
    })
  })

  describe('DropdownMenu', () => {
    it('opens on trigger click, triggers item onSelect, and closes on Escape', async () => {
      const user = userEvent.setup()
      const onSelect = vi.fn()

      const Harness = () => {
        const [open, setOpen] = useState(false)
        return (
          <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
              <button type="button">Opções</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onSelect}>Editar</DropdownMenuItem>
              <DropdownMenuItem>Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }

      render(<Harness />)
      const trigger = screen.getByRole('button', { name: 'Opções' })
      await user.click(trigger)

      const item = await screen.findByRole('menuitem', { name: 'Editar' })
      await user.click(item)
      expect(onSelect).toHaveBeenCalledTimes(1)

      await user.click(trigger)
      expect(await screen.findByRole('menuitem', { name: 'Excluir' })).toBeDefined()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('menuitem', { name: 'Excluir' })).toBeNull()
    })
  })

  describe('PointMenu', () => {
    it('mounts into document.body with role="menu" and stops click propagation to parent', async () => {
      const user = userEvent.setup()
      const onParentClick = vi.fn()
      const onItemClick = vi.fn()

      render(
        <div onClick={onParentClick}>
          <PointMenu open x={120} y={80} onClose={vi.fn()} role="menu">
            <button type="button" role="menuitem" onClick={onItemClick}>
              Executar item
            </button>
          </PointMenu>
        </div>
      )

      const menu = screen.getByRole('menu')
      expect(document.body.contains(menu)).toBe(true)

      await user.click(screen.getByRole('menuitem', { name: 'Executar item' }))
      expect(onItemClick).toHaveBeenCalledTimes(1)
      expect(onParentClick).not.toHaveBeenCalled()
    })

    it('calls onClose on Escape and on outside pointerdown', async () => {
      const user = userEvent.setup()
      const onClose = vi.fn()

      render(
        <div>
          <button type="button">Fora</button>
          <PointMenu open x={50} y={60} onClose={onClose} role="menu">
            <button type="button" role="menuitem">
              Item
            </button>
          </PointMenu>
        </div>
      )

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)

      onClose.mockClear()
      await user.click(screen.getByRole('button', { name: 'Fora' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('preserves prior focus when onOpenAutoFocus calls preventDefault', () => {
      const onClose = vi.fn()
      const { rerender } = render(
        <div>
          <input aria-label="Campo ativo" />
        </div>
      )

      const input = screen.getByLabelText('Campo ativo')
      input.focus()
      expect(document.activeElement).toBe(input)

      rerender(
        <div>
          <input aria-label="Campo ativo" />
          <PointMenu
            open
            x={90}
            y={90}
            onClose={onClose}
            role="menu"
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <button type="button" role="menuitem">
              Copiar seleção
            </button>
          </PointMenu>
        </div>
      )

      expect(screen.getByRole('menu')).toBeDefined()
      expect(document.activeElement).toBe(input)
    })
  })
})
