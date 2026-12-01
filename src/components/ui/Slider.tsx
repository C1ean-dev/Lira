import React from 'react'
import * as SliderPrimitive from '@radix-ui/react-slider'
import { cn } from '../../lib/cn'

export interface SliderProps
  extends React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> {
  size?: 'sm' | 'md'
  trackClassName?: string
  trackStyle?: React.CSSProperties
  rangeClassName?: string
  thumbClassName?: string
}

export const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  SliderProps
>(
  (
    {
      className,
      size = 'md',
      trackClassName,
      trackStyle,
      rangeClassName,
      thumbClassName,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      'aria-valuetext': ariaValueText,
      ...props
    },
    ref
  ) => (
    <SliderPrimitive.Root
      ref={ref}
      className={cn(
        'relative flex w-full touch-none select-none items-center cursor-pointer data-[disabled]:cursor-not-allowed',
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track
        style={trackStyle}
        className={cn(
          'relative w-full grow overflow-hidden rounded-full border border-lira-quiet bg-lira-ground',
          size === 'sm' ? 'h-1' : 'h-1.5',
          trackClassName
        )}
      >
        <SliderPrimitive.Range className={cn('absolute h-full bg-lira-accent', rangeClassName)} />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-valuetext={ariaValueText}
        className={cn(
          'block rounded-full border-2 border-lira-ground bg-lira-accent transition-colors hover:bg-lira-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lira-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
          size === 'sm' ? 'h-3 w-3' : 'h-4 w-4',
          thumbClassName
        )}
      />
    </SliderPrimitive.Root>
  )
)
Slider.displayName = SliderPrimitive.Root.displayName

export interface ScalarSliderProps
  extends Omit<SliderProps, 'value' | 'defaultValue' | 'onValueChange' | 'onValueCommit'> {
  value: number
  onValueChange: (value: number) => void
  onValueCommit?: (value: number) => void
}

export const ScalarSlider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  ScalarSliderProps
>(({ value, onValueChange, onValueCommit, ...props }, ref) => (
  <Slider
    ref={ref}
    value={[value]}
    onValueChange={([next]) => {
      if (next !== undefined) onValueChange(next)
    }}
    onValueCommit={
      onValueCommit
        ? ([next]) => {
            if (next !== undefined) onValueCommit(next)
          }
        : undefined
    }
    {...props}
  />
))
ScalarSlider.displayName = 'ScalarSlider'
