'use client';

import PhotoModalClose from '@/svg_components/PhotoModalClose';
import PhotoUploadCircle from '@/svg_components/PhotoUploadCircle';
import Minus from '@/svg_components/Minus';
import MagnifyingGlass from '@/svg_components/MagnifyingGlass';
import Plus from '@/svg_components/Plus';
import { useState, useRef, useCallback } from 'react';
import Cropper, { Area } from 'react-easy-crop';
import { useTranslations } from 'next-intl';

interface EditCoverPhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (imageUrl: string) => void;
  /** Removes the saved cover photo. Called when "Delete Photo" is clicked while a cover is saved. */
  onDelete?: () => void;
  currentCoverPhoto?: string | null;
}

// Helper function to create a cropped image
const createCroppedImage = async (imageSrc: string, pixelCrop: Area): Promise<string> => {
  const image = new Image();
  image.src = imageSrc;

  await new Promise((resolve) => {
    image.onload = resolve;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('No 2d context');
  }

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

export default function EditCoverPhotoModal({
  isOpen,
  onClose,
  onApply,
  onDelete,
  currentCoverPhoto,
}: EditCoverPhotoModalProps) {
  const t = useTranslations('settings');
  const [uploadedImage, setUploadedImage] = useState<string | null>(currentCoverPhoto || null);
  const [isDragging, setIsDragging] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onCropComplete = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleFileSelect = useCallback((file: File) => {
    if (file && (file.type === 'image/png' || file.type === 'image/jpeg')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setUploadedImage(e.target?.result as string);
        // Reset crop state for new image
        setCrop({ x: 0, y: 0 });
        setZoom(1);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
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
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDeletePhoto = () => {
    setUploadedImage(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    // A cover is saved: remove it for real, not just from this preview.
    if (currentCoverPhoto && onDelete) {
      onDelete();
      onClose();
    }
  };

  const handleChangePhoto = () => {
    fileInputRef.current?.click();
  };

  const handleApply = async () => {
    if (uploadedImage && croppedAreaPixels) {
      try {
        const croppedImage = await createCroppedImage(uploadedImage, croppedAreaPixels);
        onApply(croppedImage);
        onClose();
      } catch (error) {
        console.error('Error cropping image:', error);
        // Fallback to original image if cropping fails
        onApply(uploadedImage);
        onClose();
      }
    } else if (uploadedImage) {
      onApply(uploadedImage);
      onClose();
    }
  };

  const handleClose = () => {
    setUploadedImage(currentCoverPhoto || null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    onClose();
  };

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev + 0.1, 3));
  };

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(prev - 0.1, 1));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />

      {/* Modal */}
      <div className="relative z-10 my-auto w-full max-w-[560px] rounded-2xl bg-card p-4 text-card-foreground shadow-xl sm:p-6">
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-muted">
          <PhotoModalClose className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" />
        </button>

        {/* Title */}
        <h2 className="mb-6 text-xl font-semibold text-foreground">{t('changeYourCover')}</h2>

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg"
          onChange={handleFileChange}
          className="hidden"
        />

        {!uploadedImage ? (
          /* Upload Area - Initial State */
          <div
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 transition-colors sm:p-10 ${
              isDragging ? 'border-[#4B9BD8] bg-primary/10' : 'border-border'
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}>
            {/* Upload Icon */}
            <div className="mb-4">
              <PhotoUploadCircle xmlns="http://www.w3.org/2000/svg" />
            </div>

            {/* Text */}
            <p className="mb-1 text-center text-base font-medium text-foreground">{t('uploadCoverHint')}</p>
            <p className="mb-6 text-center text-sm text-muted-foreground">{t('pngJpgAccepted')}</p>

            {/* Upload Button */}
            <button
              onClick={handleUploadClick}
              className="w-full rounded-full bg-[#4B9BD8] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#3A8AC7] sm:w-auto sm:px-16">
              {t('upload')}
            </button>
          </div>
        ) : (
          /* Image Preview with Crop Area - After Upload State */
          <div>
            {/* Cropper Container */}
            <div className="relative mb-4 h-[200px] overflow-hidden rounded-lg bg-gray-900 sm:h-[280px]">
              <Cropper
                image={uploadedImage}
                crop={crop}
                zoom={zoom}
                aspect={16 / 5}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
                showGrid={true}
                objectFit="horizontal-cover"
                style={{
                  containerStyle: {
                    width: '100%',
                    height: '100%',
                    backgroundColor: '#1a1a1a',
                  },
                  cropAreaStyle: {
                    border: '2px solid #4B9BD8',
                  },
                }}
              />
            </div>

            {/* Zoom Controls */}
            <div className="mb-4 flex items-center justify-center gap-4">
              <button
                onClick={handleZoomOut}
                disabled={zoom <= 1}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                <Minus className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2">
                <MagnifyingGlass className="h-4 w-4 text-muted-foreground" />
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="h-1 w-32 cursor-pointer appearance-none rounded-lg bg-muted accent-[#4B9BD8]"
                />
              </div>
              <button
                onClick={handleZoomIn}
                disabled={zoom >= 3}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* Instruction Text */}
            <p className="mb-4 text-center text-sm text-muted-foreground">{t('dragToReposition')}</p>

            {/* Action Buttons */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {/* Delete Photo Button */}
              <button
                onClick={handleDeletePhoto}
                className="text-sm font-medium text-red-500 transition-colors hover:text-red-600">
                {t('deletePhoto')}
              </button>

              {/* Right Side Buttons */}
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
                {/* Change Photo Button */}
                <button
                  onClick={handleChangePhoto}
                  className="rounded-full border border-[#4B9BD8] px-3 py-2.5 text-sm font-medium text-[#4B9BD8] transition-colors hover:bg-primary/10 sm:px-6">
                  {t('changePhoto')}
                </button>

                {/* Apply Button */}
                <button
                  onClick={handleApply}
                  className="rounded-full bg-[#4B9BD8] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#3A8AC7] sm:px-8">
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
