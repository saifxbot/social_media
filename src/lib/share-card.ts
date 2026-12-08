/** Create a Story image locally without sending content to an external service. */
export async function createShareCard(title: string, url: string, caption: string): Promise<Blob> {
  const { toCanvas } = await import('qrcode');
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image creation is unavailable');
  context.fillStyle = '#eff6ff';
  context.fillRect(0, 0, 1080, 1920);
  context.fillStyle = '#2563eb';
  context.font = 'bold 64px sans-serif';
  context.fillText('Amanah', 88, 180);
  context.fillStyle = '#111827';
  context.font = '48px sans-serif';
  context.textAlign = 'center';
  context.direction = /[\u0600-\u06ff]/.test(title) ? 'rtl' : 'ltr';
  const plainTitle = new DOMParser().parseFromString(title, 'text/html').body.textContent || 'Amanah';
  const lines: string[] = [];
  let line = '';
  for (const character of Array.from(plainTitle.replace(/\s+/g, ' ').trim()).slice(0, 1200)) {
    if (context.measureText(line + character).width > 880) {
      lines.push(line);
      line = character;
    } else {
      line += character;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 12).forEach((text, index) => {
    context.fillText(index === 11 && lines.length > 12 ? `${text.slice(0, -2)}…` : text, 540, 400 + index * 72);
  });
  const qr = document.createElement('canvas');
  await toCanvas(qr, url, { width: 320, margin: 2 });
  context.drawImage(qr, 380, 1400);
  context.font = '32px sans-serif';
  context.fillText(caption, 540, 1780, 900);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Image creation failed'));
    }, 'image/png');
  });
}
