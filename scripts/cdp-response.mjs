// A CDP response can settle only a pending, locally issued numeric request.
export function settleCdpResponse(data, pending) {
  if (typeof data !== 'string') return
  let message
  try {
    message = JSON.parse(data)
  } catch {
    return
  }
  if (!message || typeof message !== 'object' || Array.isArray(message)) return
  const { id } = message
  if (!Number.isSafeInteger(id) || id <= 0) return
  const callback = pending.get(id)
  if (typeof callback !== 'function') return
  // Delete before settling so a duplicate response cannot invoke it again.
  pending.delete(id)
  callback(message)
}
