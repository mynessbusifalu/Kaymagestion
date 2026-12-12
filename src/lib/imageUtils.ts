export interface CompressOptions {
  maxDimension?: number;
  quality?: number;
  maxDataUrlChars?: number;
}

export async function compressImageToDataUrl(
  file: File,
  options: CompressOptions = {},
): Promise<string> {
  const { maxDimension = 720, quality = 0.78, maxDataUrlChars = 280_000 } = options;

  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez choisir un fichier image (JPG, PNG ou WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Cette image dépasse 15 Mo. Choisissez une photo plus légère.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire cette image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Votre navigateur ne permet pas de compresser l’image.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let currentQuality = quality;
    let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);

    while (dataUrl.length > maxDataUrlChars && currentQuality > 0.35) {
      currentQuality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
    }

    if (dataUrl.length > maxDataUrlChars) {
      throw new Error('Image trop volumineuse après compression. Essayez une autre photo.');
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
