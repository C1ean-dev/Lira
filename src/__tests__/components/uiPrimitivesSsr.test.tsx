import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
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

describe('UI primitives SSR compatibility (no document)', () => {
  it('renders DialogContent inline when open=true and nothing when open=false', () => {
    const openHtml = renderToStaticMarkup(
      <Dialog open onOpenChange={vi.fn()}>
        <DialogContent>
          <DialogTitle>Título SSR</DialogTitle>
          <DialogDescription>Descrição SSR</DialogDescription>
          <div>Corpo do diálogo</div>
        </DialogContent>
      </Dialog>
    )
    expect(openHtml).toContain('Título SSR')
    expect(openHtml).toContain('Descrição SSR')
    expect(openHtml).toContain('Corpo do diálogo')

    const closedHtml = renderToStaticMarkup(
      <Dialog open={false} onOpenChange={vi.fn()}>
        <DialogContent>
          <DialogTitle>Oculto</DialogTitle>
        </DialogContent>
      </Dialog>
    )
    expect(closedHtml).toBe('')
  })

  it('renders PopoverContent inline when open=true', () => {
    const html = renderToStaticMarkup(
      <Popover open onOpenChange={vi.fn()}>
        <PopoverTrigger asChild>
          <button type="button">Abrir</button>
        </PopoverTrigger>
        <PopoverContent>Conteúdo Popover SSR</PopoverContent>
      </Popover>
    )
    expect(html).toContain('Abrir')
    expect(html).toContain('Conteúdo Popover SSR')
  })

  it('renders DropdownMenuContent items inline when open=true', () => {
    const html = renderToStaticMarkup(
      <DropdownMenu open onOpenChange={vi.fn()}>
        <DropdownMenuTrigger asChild>
          <button type="button">Menu</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Ação 1</DropdownMenuItem>
          <DropdownMenuItem>Ação 2</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
    expect(html).toContain('Menu')
    expect(html).toContain('Ação 1')
    expect(html).toContain('Ação 2')
  })

  it('renders PointMenu inline with coordinates when open=true and nothing when open=false', () => {
    const openHtml = renderToStaticMarkup(
      <PointMenu open x={40} y={60} onClose={vi.fn()} role="menu">
        <button type="button" role="menuitem">
          Copiar
        </button>
      </PointMenu>
    )
    expect(openHtml).toContain('role="menu"')
    expect(openHtml).toContain('left:40px')
    expect(openHtml).toContain('top:60px')
    expect(openHtml).toContain('Copiar')

    const closedHtml = renderToStaticMarkup(
      <PointMenu open={false} x={40} y={60} onClose={vi.fn()} role="menu">
        <button type="button" role="menuitem">
          Copiar
        </button>
      </PointMenu>
    )
    expect(closedHtml).toBe('')
  })
})
