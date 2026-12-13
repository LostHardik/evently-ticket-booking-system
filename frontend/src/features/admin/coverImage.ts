// Three bytes become four base64 characters. Stay within the API's 64 KiB limit.
const maxEncodedLength = Math.floor(64 * 1024 / 3) * 4
const webpPrefix = 'data:image/webp;base64,'

export async function prepareCover(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP image.')
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image of 5 MB or less.')

  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This image could not be opened. Choose a different file.')
  })
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Image processing is unavailable in this browser.')
    const scale = Math.min(image.width / 16, image.height / 9)
    const width = scale * 16
    const height = scale * 9
    for (const size of [800, 512]) {
      canvas.width = size
      canvas.height = size * 9 / 16
      context.drawImage(image, (image.width - width) / 2, (image.height - height) / 2,
        width, height, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.85, 0.65, 0.45]) {
        const cover = canvas.toDataURL('image/webp', quality)
        if (cover.startsWith(webpPrefix) && cover.length - webpPrefix.length <= maxEncodedLength) return cover
      }
    }
    throw new Error('Could not prepare this cover. Try a smaller photo in Edge or Chrome.')
  } finally {
    image.close()
  }
}
