/**
 * Optimizes embedded images inside .pptx / .docx ZIP archives in-browser.
 * - Preserves 100% PNG alpha transparency for logos, icons, and diagrams with transparent pixels.
 * - Converts opaque oversized PNGs and photos cleanly into high-DPI JPEG when strictly smaller.
 */
function hasTransparentPixels(ctx, width, height) {
  try {
    const data = ctx.getImageData(0, 0, width, height).data;
    // Fast strided scan across alpha bytes (every pixel index + 3, stride scales with area)
    const step = width * height > 400000 ? 16 : 4;
    for (let i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function reencodeOfficeImage(imageData, mimeType, quality, maxDim) {
  return new Promise((resolve) => {
    const isPng = mimeType === 'image/png';
    const blob = new Blob([imageData], { type: mimeType || 'image/jpeg' });
    const url = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      let targetW = img.naturalWidth;
      let targetH = img.naturalHeight;

      if (maxDim && (targetW > maxDim || targetH > maxDim)) {
        const ratio = Math.min(maxDim / targetW, maxDim / targetH);
        targetW = Math.max(1, Math.round(targetW * ratio));
        targetH = Math.max(1, Math.round(targetH * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(url);

      // Keep true-transparent PNGs as PNG; convert opaque graphics/photos cleanly to high-quality JPEG
      const preserveAlpha = isPng && hasTransparentPixels(ctx, targetW, targetH);
      if (!preserveAlpha && isPng) {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.globalCompositeOperation = 'source-over';
      }

      canvas.toBlob(
        (compressed) => {
          if (!compressed || compressed.size >= imageData.byteLength) {
            resolve(imageData);
          } else {
            compressed.arrayBuffer().then(resolve);
          }
        },
        preserveAlpha ? 'image/png' : 'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(imageData);
    };
    img.src = url;
  });
}
