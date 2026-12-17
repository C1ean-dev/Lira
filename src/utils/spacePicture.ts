// Keep space icons small enough for persistence and room metadata messages.
export const MAX_SPACE_PICTURE_LENGTH = 64 * 1024

export function isSpacePicture(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_SPACE_PICTURE_LENGTH &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
}
