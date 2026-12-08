'use client';

import { useRef, useState } from 'react';
import { CloudUpload } from 'lucide-react';
import { GenericDialog } from './GenericDialog';
import Button from '@/components/shared/ui/button';

const AVATAR_COUNT = 20;
const AVATARS = Array.from({ length: AVATAR_COUNT }, (_, i) => `/images/avatars/avatar-${i + 1}.png`);

export type ChoosePictureResult = { type: 'avatar'; src: string } | { type: 'file'; file: File };

interface ChooseYourPictureDialogProps {
  setShown: (isOpen: boolean) => void;
  onChoose: (result: ChoosePictureResult) => void;
  /** Label for the IMAGES tab upload zone (default: "Cover") */
  uploadLabel?: string;
}

export function ChooseYourPictureDialog({ setShown, onChoose, uploadLabel = 'Cover' }: ChooseYourPictureDialogProps) {
  const [activeTab, setActiveTab] = useState<'avatar' | 'images'>('avatar');
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    if (uploadPreview) URL.revokeObjectURL(uploadPreview);
    setShown(false);
  };

  const handleChoose = () => {
    if (activeTab === 'avatar' && selectedAvatar) {
      onChoose({ type: 'avatar', src: selectedAvatar });
    } else if (activeTab === 'images' && uploadedFile) {
      onChoose({ type: 'file', file: uploadedFile });
    }
    if (uploadPreview) URL.revokeObjectURL(uploadPreview);
    handleClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && (file.type === 'image/png' || file.type === 'image/jpeg')) {
      if (uploadPreview) URL.revokeObjectURL(uploadPreview);
      setUploadedFile(file);
      setUploadPreview(URL.createObjectURL(file));
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && (file.type === 'image/png' || file.type === 'image/jpeg')) {
      if (uploadPreview) URL.revokeObjectURL(uploadPreview);
      setUploadedFile(file);
      setUploadPreview(URL.createObjectURL(file));
    }
  };

  const handleDragOver = (e: React.DragEvent) => e.preventDefault();

  const canChoose = (activeTab === 'avatar' && selectedAvatar) || (activeTab === 'images' && uploadedFile);

  return (
    <GenericDialog title="Choose your picture" handleClose={handleClose}>
      <div className="px-3 pb-4 sm:px-6 sm:pb-6">
        {/* Tabs */}
        <div className="mb-6 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('avatar')}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'avatar'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}>
            AVATAR
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('images')}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'images'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}>
            IMAGES
          </button>
        </div>

        {/* Avatar tab content */}
        {activeTab === 'avatar' && (
          <div className="mb-6 grid grid-cols-3 gap-4 min-[420px]:grid-cols-4 sm:grid-cols-5 sm:gap-6">
            {AVATARS.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSelectedAvatar(src)}
                className={`relative flex aspect-square w-full max-w-20 items-center justify-self-center overflow-hidden rounded-full border-2 transition-colors ${
                  selectedAvatar === src
                    ? 'border-primary ring-2 ring-primary ring-offset-2'
                    : 'border-border hover:border-primary/50'
                }`}>
                <img src={src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {/* Images tab content */}
        {activeTab === 'images' && (
          <div className="mb-6">
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary/40 bg-muted/30 py-10 transition-colors hover:border-primary/60 hover:bg-muted/50">
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="hidden"
              />
              {uploadPreview ? (
                <img
                  src={uploadPreview}
                  alt="Upload preview"
                  className="mb-3 max-h-32 max-w-full rounded-lg object-contain"
                />
              ) : (
                <CloudUpload className="mb-3 h-12 w-12 text-primary" strokeWidth={1.5} />
              )}
              <p className="text-center text-sm font-medium text-foreground">
                Click below and upload your {uploadLabel}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">png, and jpg accepted</p>
              <span onClick={(e) => e.stopPropagation()}>
                <Button
                  mode="primary"
                  size="small"
                  className="mt-4 rounded-lg"
                  onPress={() => fileInputRef.current?.click()}>
                  Upload
                </Button>
              </span>
            </div>
          </div>
        )}

        {/* Footer buttons */}
        <div className="flex justify-end gap-3">
          <Button onPress={handleClose} mode="subtle" size="medium" className="rounded-lg">
            Cancel
          </Button>
          <button
            type="button"
            onClick={handleChoose}
            disabled={!canChoose}
            className="rounded-lg bg-primary px-6 py-2.5 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">
            Choose
          </button>
        </div>
      </div>
    </GenericDialog>
  );
}
