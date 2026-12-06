export function mountCanvas(host: HTMLElement, canvas: HTMLCanvasElement): void {
  if (typeof host.replaceChildren === 'function') {
    host.replaceChildren(canvas)
    return
  }

  host.textContent = ''
  host.appendChild(canvas)
}
