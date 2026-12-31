export const IMAGE_LIMIT = 5 * 1024 * 1024;
export function imageExtension(type: string, bytes: Uint8Array) {
  const starts = (...magic: number[]) => magic.every((byte, i) => bytes[i] === byte);
  switch (type) {
    case 'image/jpeg':
      return starts(255, 216, 255) ? 'jpg' : null;
    case 'image/png':
      return starts(137, 80, 78, 71, 13, 10, 26, 10) ? 'png' : null;
    case 'image/webp':
      return starts(82, 73, 70, 70) && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
        ? 'webp'
        : null;
    case 'image/gif':
      return starts(71, 73, 70, 56) && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97
        ? 'gif'
        : null;
    default:
      return null;
  }
}
