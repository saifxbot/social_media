/**
 * Client-side image blur utility
 * Blurs images in the browser using Canvas API before upload
 */

/**
 * Blur an image file using canvas
 * @param file - Original image file
 * @param blurAmount - Blur amount (default: 50px)
 * @returns Blurred image as a new File object
 */
export async function blurImageClient(file: File, blurAmount: number = 50): Promise<File> {
  return new Promise((resolve, reject) => {
    try {
      // Create image element
      const img = new Image();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }

      img.onload = () => {
        try {
          // Set canvas dimensions to match image
          canvas.width = img.width;
          canvas.height = img.height;

          // Apply blur filter
          ctx.filter = `blur(${blurAmount}px)`;

          // Draw image with blur
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          // Convert canvas to blob
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('Failed to create blob from canvas'));
                return;
              }

              // Create new File from blob
              const blurredFile = new File([blob], file.name, {
                type: file.type,
                lastModified: Date.now(),
              });

              console.log(`[Blur] Image blurred: ${file.name} (${(blob.size / 1024).toFixed(1)}KB)`);

              // Clean up
              URL.revokeObjectURL(img.src);

              resolve(blurredFile);
            },
            file.type,
            0.8,
          ); // 80% quality
        } catch (error) {
          reject(error);
        }
      };

      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };

      // Load image
      img.src = URL.createObjectURL(file);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Create a blurred preview URL for display
 * @param file - Original image file
 * @param blurAmount - Blur amount (default: 50px)
 * @returns Object URL for blurred image
 */
export async function createBlurredPreview(file: File, blurAmount: number = 50): Promise<string> {
  const blurredFile = await blurImageClient(file, blurAmount);
  return URL.createObjectURL(blurredFile);
}
