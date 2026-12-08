'use client';

import PhotoModalClose from '@/svg_components/PhotoModalClose';
import PhotoUploadCircle from '@/svg_components/PhotoUploadCircle';
import Minus from '@/svg_components/Minus';
import Plus from '@/svg_components/Plus';
import { useState, useRef, useCallback } from 'react';
import Cropper, { Area } from 'react-easy-crop';
import { useTranslations } from 'next-intl';

interface EditProfilePhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (imageUrl: string) => void;
  currentPhoto?: string | null;
}

const createCroppedImage = async (imageSrc: string, pixelCrop: Area): Promise<string> => {
  const image = new Image();
  image.src = imageSrc;
  await new Promise((resolve) => {
    image.onload = resolve;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2d context');

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;
  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height,
  );
  return canvas.toDataURL('image/jpeg', 0.9);
};

export default function EditProfilePhotoModal({ isOpen, onClose, onApply, currentPhoto }: EditProfilePhotoModalProps) {
  const t = useTranslations('settings');
  const [uploadedImage, setUploadedImage] = useState<string | null>(currentPhoto || null);
  const [isDragging, setIsDragging] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onCropComplete = useCallback((_: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const handleFileSelect = useCallback((file: File) => {
    if (file && (file.type === 'image/png' || file.type === 'image/jpeg')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setUploadedImage(e.target?.result as string);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleDeletePhoto = () => {
    setUploadedImage(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleApply = async () => {
    if (uploadedImage && croppedAreaPixels) {
      try {
        const cropped = await createCroppedImage(uploadedImage, croppedAreaPixels);
        onApply(cropped);
        onClose();
      } catch {
        onApply(uploadedImage);
        onClose();
      }
    } else if (uploadedImage) {
      onApply(uploadedImage);
      onClose();
    }
  };

  const handleClose = () => {
    setUploadedImage(currentPhoto || null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />

      <div className="relative z-10 my-auto w-full max-w-[420px] rounded-2xl bg-card p-4 text-card-foreground shadow-xl sm:p-6">
        {/* Close */}
        <button
          onClick={handleClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-muted">
          <PhotoModalClose className="h-5 w-5" />
        </button>

        <h2 className="mb-6 text-xl font-semibold text-foreground">{t('changeYourPhoto')}</h2>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg"
          onChange={handleFileChange}
          className="hidden"
        />

        {!uploadedImage ? (
          <div
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 transition-colors sm:p-8 ${
              isDragging ? 'border-[#4B9BD8] bg-primary/10' : 'border-border'
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}>
            <div className="mb-4">
              <PhotoUploadCircle />
            </div>
            <p className="mb-1 text-center text-base font-medium text-foreground">{t('uploadPhotoHint')}</p>
            <p className="mb-6 text-center text-sm text-muted-foreground">{t('pngJpgAccepted')}</p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-full bg-[#4B9BD8] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#3A8AC7] sm:w-auto sm:px-12">
              {t('upload')}
            </button>
          </div>
        ) : (
          <div>
            {/* Circular crop area */}
            <div className="relative mb-4 h-[210px] overflow-hidden rounded-lg bg-gray-900 sm:h-[260px]">
              <Cropper
                image={uploadedImage}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
                style={{
                  containerStyle: { width: '100%', height: '100%', backgroundColor: '#1a1a1a' },
                  cropAreaStyle: { border: '2px solid #4B9BD8' },
                }}
              />
            </div>

            {/* Zoom */}
            <div className="mb-4 flex items-center justify-center gap-4">
              <button
                onClick={() => setZoom((z) => Math.max(z - 0.1, 1))}
                disabled={zoom <= 1}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                <Minus className="h-4 w-4" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="h-1 w-32 cursor-pointer appearance-none rounded-lg bg-muted accent-[#4B9BD8]"
              />
              <button
                onClick={() => setZoom((z) => Math.min(z + 0.1, 3))}
                disabled={zoom >= 3}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 text-center text-sm text-muted-foreground">{t('dragToReposition')}</p>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                onClick={handleDeletePhoto}
                className="text-sm font-medium text-red-500 transition-colors hover:text-red-600">
                {t('deletePhoto')}
              </button>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-full border border-[#4B9BD8] px-3 py-2.5 text-sm font-medium text-[#4B9BD8] transition-colors hover:bg-primary/10 sm:px-5">
                  {t('changePhoto')}
                </button>
                <button
                  onClick={handleApply}
                  className="rounded-full bg-[#4B9BD8] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#3A8AC7] sm:px-7">
                  {t('apply')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
