/** Pictures are shrunk before they are stored: the lists live in the database and in every backup. */
export async function shrink(source: ImageBitmapSource) {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = canvas.toDataURL('image/webp', 0.8);
  // A WebView that can't write WebP (iOS) answers with a far bigger PNG.
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.8);
}

/** A stored JPEG picture as WebP, or as it was when that isn't smaller or it can't be read. */
export async function toWebp(picture: string) {
  try {
    const image = Object.assign(new Image(), { src: picture });
    await image.decode();
    const next = await shrink(image);
    return next.startsWith('data:image/webp') && next.length < picture.length ? next : picture;
  } catch {
    return picture;
  }
}
