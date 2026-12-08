export const isValidFileType = (fileType: string) => {
  const subtype = (fileType.split('/')[1] || '').toLowerCase();
  // Browsers may send jpeg as jpg; Mac videos often use quicktime for .mov.
  const validTypes = [
    'jpg',
    'jpeg',
    'png',
    'webp',
    'gif',
    'heic',
    'heif',
    'mp4',
    'mov',
    'quicktime',
    'avi',
    'webm',
  ];
  return validTypes.includes(subtype);
};
