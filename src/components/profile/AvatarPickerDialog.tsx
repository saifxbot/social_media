'use client';

import { useRef, useState } from 'react';
import { X } from 'lucide-react';

const PRESET_AVATARS = [
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Felix&backgroundColor=b6e3f4',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Nadia&backgroundColor=ffdfbf',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Leila&backgroundColor=c0aede',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Omar&backgroundColor=d1d4f9',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Yasmin&backgroundColor=ffd5dc',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Hassan&backgroundColor=b6e3f4',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Fatima&backgroundColor=ffdfbf',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Ibrahim&backgroundColor=c0aede',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Sara&backgroundColor=d1d4f9',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Khalid&backgroundColor=ffd5dc',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Amina&backgroundColor=b6e3f4',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Tariq&backgroundColor=ffdfbf',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Zara&backgroundColor=c0aede',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Yusuf&backgroundColor=d1d4f9',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Maryam&backgroundColor=ffd5dc',
];

interface AvatarPickerDialogProps {
  onClose: () => void;
  onPresetSelect: (url: string) => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isPending?: boolean;
}

export function AvatarPickerDialog({ onClose, onPresetSelect, onFileChange, isPending }: AvatarPickerDialogProps) {
  const [tab, setTab] = useState<'avatar' | 'image'>('avatar');
  const [selected, setSelected] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleChoose = () => {
    if (tab === 'avatar' && selected) {
      onPresetSelect(selected);
      onClose();
    } else if (tab === 'image') {
      fileRef.current?.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFileChange(e);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-card text-card-foreground shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pb-4 pt-5">
          <h2 className="text-xl font-semibold text-foreground">Choose your picture</h2>
          <button onClick={onClose} className="rounded-full p-1 text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mx-6 mb-4 flex overflow-hidden rounded-full border border-border bg-muted">
          <button
            onClick={() => setTab('avatar')}
            className={`flex-1 rounded-full py-2 text-sm font-medium transition-all ${
              tab === 'avatar' ? 'bg-primary text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}>
            AVATAR
          </button>
          <button
            onClick={() => setTab('image')}
            className={`flex-1 rounded-full py-2 text-sm font-medium transition-all ${
              tab === 'image' ? 'bg-primary text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}>
            IMAGE
          </button>
        </div>

        {/* Content */}
        <div className="px-6 pb-4">
          {tab === 'avatar' ? (
            <div className="grid max-h-64 grid-cols-5 gap-3 overflow-y-auto py-1 pr-1">
              {PRESET_AVATARS.map((url) => (
                <button
                  key={url}
                  onClick={() => setSelected(url)}
                  className={`h-16 w-16 overflow-hidden rounded-full border-2 transition-all focus:outline-none ${
                    selected === url ? 'scale-105 border-primary shadow-md' : 'border-transparent hover:border-border'
                  }`}>
                  <img src={url} alt="Avatar" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 py-8">
              <p className="text-sm text-muted-foreground">Upload a photo from your device</p>
              <input
                ref={fileRef}
                type="file"
                name="file"
                accept="image/png, image/jpg, image/jpeg"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="rounded-full border border-border px-6 py-2 text-sm font-medium text-foreground hover:bg-muted">
                Browse files
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-border px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-full border border-border px-5 py-2 text-sm font-medium text-muted-foreground hover:bg-muted">
            Cancel
          </button>
          {tab === 'avatar' && (
            <button
              onClick={handleChoose}
              disabled={!selected || isPending}
              className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50">
              {isPending ? 'Saving...' : 'Choose'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
