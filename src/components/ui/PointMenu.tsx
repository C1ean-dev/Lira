import React, { useRef } from 'react'
import { cn } from '../../lib/cn'
import { Popover, PopoverAnchor, PopoverContent, type PopoverContentProps } from './Popover'

export function createPointRect(x: number, y: number): DOMRect {
  return {
    x,
    y,
    left: x,
    top: y,
    right: x,
    bottom: y,
    width: 0,
    height: 0,
    toJSON() {
      return { x, y, left: x, top: y, right: x, bottom: y, width: 0, height: 0 }
    },
  }
}

export interface PointMenuProps
  extends Omit<
    PopoverContentProps,
    'side' | 'align' | 'sideOffset' | 'collisionPadding' | 'avoidCollisions'
  > {
  open?: boolean
  x: number
  y: number
  onClose: () => void
  modal?: boolean
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  collisionPadding?: number
  container?: HTMLElement | null
}

/**
 * Popover anchored to a virtual pointer coordinate `(x, y)` with automatic
 * viewport collision handling, intended for context and point-triggered menus.
 */
export const PointMenu: React.FC<PointMenuProps> = ({
  open = true,
  x,
  y,
  onClose,
  children,
  className,
  style,
  modal = false,
  side = 'bottom',
  align = 'start',
  sideOffset = 0,
  collisionPadding = 10,
  container,
  onClick,
  onContextMenu,
  ...contentProps
}) => {
  const virtualRef = useRef<{ getBoundingClientRect: () => DOMRect }>({
    getBoundingClientRect: () => createPointRect(x, y),
  })
  virtualRef.current.getBoundingClientRect = () => createPointRect(x, y)

  const isSsr = typeof document === 'undefined'

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
      modal={modal}
    >
      <PopoverAnchor virtualRef={virtualRef} />
      <PopoverContent
        side={side}
        align={align}
        sideOffset={sideOffset}
        avoidCollisions
        collisionPadding={collisionPadding}
        container={container}
        style={isSsr ? { left: x, top: y, ...style } : style}
        className={cn(
          'z-[100] w-56 rounded-xl border border-dashed border-lira-rule bg-lira-panel p-2 select-none text-lira-ink font-mono outline-none',
          className
        )}
        onClick={(e) => {
          e.stopPropagation()
          onClick?.(e)
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          onContextMenu?.(e)
        }}
        {...contentProps}
      >
        {children}
      </PopoverContent>
    </Popover>
  )
}
