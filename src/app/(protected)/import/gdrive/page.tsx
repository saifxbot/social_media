'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { FileVideo, Folder, Calendar, HardDrive, X } from 'lucide-react';

import { ImportHeader } from './components/ImportHeader';
import { SelectFromDriveButton } from './components/SelectFromDriveButton';
import { StickySubmitBar } from './components/StickySubmitBar';
import { loadGooglePicker } from '@/lib/googlePicker';
import FileProcessingLoader from './components/FileProcessingLoader';
import { SelectedFile } from './types';
import SearchFilterBar from './components/SearchFilterBar';
import FileTable from './components/FileTable';
import { validateFilename, sanitizeFilename } from './utils';
import ValidationSummary from './components/ValidationSummary';
import { useTranslations } from 'next-intl';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_AUTH_GOOGLE_ID!;
// Picker's app ID must be the Cloud project NUMBER (the digits before the first '-' in the
// client ID). With drive.file, that is what grants our server access to the picked files.
const GOOGLE_PROJECT_NUMBER = GOOGLE_CLIENT_ID.split('-')[0];

export default function GdriveImport() {
  const t = useTranslations('auth');
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState({ current: 0, total: 0 });
  const [searchTerm, setSearchTerm] = useState('');

  const { data: session } = useSession();
  const router = useRouter();

  // Filter files based on search
  const filteredFiles = useMemo(() => {
    if (!searchTerm.trim()) return selectedFiles;

    const term = searchTerm.toLowerCase();
    return selectedFiles.filter(
      (file) =>
        file.name.toLowerCase().includes(term) ||
        file.parentName.toLowerCase().includes(term) ||
        (file.playlistName && file.playlistName.toLowerCase().includes(term)),
    );
  }, [selectedFiles, searchTerm]);

  /* --------------------------------------------
   * Google Drive Picker with Enhanced Metadata
   * ------------------------------------------ */
  const handleSelectFromDrive = async () => {
    try {
      setIsLoading(true);

      // Get fresh access token
      const res = await fetch('/api/auth/google/access-token');
      // No Drive grant yet (404) or it was revoked (401): ask for Drive access now, not at login.
      if (res.status === 404 || res.status === 401) {
        window.location.href = '/api/auth/google/drive/connect';
        return;
      }
      if (!res.ok) throw new Error('Failed to fetch Google access token');

      const { accessToken } = await res.json();
      if (!accessToken) throw new Error('No access token returned');

      await loadGooglePicker();

      const docsView = new window.google.picker.DocsView(window.google.picker.ViewId.DOCS)
        .setMimeTypes('video/mp4,video/quicktime,video/x-matroska,video/webm,video/x-msvideo,video/avi')
        .setIncludeFolders(true);

      const picker = new window.google.picker.PickerBuilder()
        .setOAuthToken(accessToken)
        .setDeveloperKey(process.env.NEXT_PUBLIC_GOOGLE_API_KEY!)
        .setAppId(GOOGLE_PROJECT_NUMBER)
        .addView(docsView)
        .enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED)
        .setCallback(async (data: any) => {
          if (data.action !== window.google.picker.Action.PICKED) {
            setIsLoading(false);
            return;
          }

          // Show processing loader
          setIsProcessing(true);
          setProcessingProgress({ current: 0, total: data.docs.length });

          const files: SelectedFile[] = [];

          // Process files sequentially with progress updates
          for (let i = 0; i < data.docs.length; i++) {
            const doc = data.docs[i];

            try {
              let parentName = 'My Drive';
              let modifiedTime: string | undefined;
              let thumbnailUrl: string | undefined;

              // Fetch enhanced metadata
              if (doc.parentId) {
                try {
                  const folderRes = await fetch(
                    `https://www.googleapis.com/drive/v3/files/${doc.parentId}?fields=name`,
                    {
                      headers: {
                        Authorization: `Bearer ${accessToken}`,
                      },
                    },
                  );

                  if (folderRes.ok) {
                    const folderData = await folderRes.json();
                    parentName = folderData.name;
                  }
                } catch {}
              }

              // Fetch file metadata (modified time, thumbnail)
              try {
                const fileRes = await fetch(
                  `https://www.googleapis.com/drive/v3/files/${doc.id}?fields=modifiedTime,thumbnailLink,videoMediaMetadata`,
                  {
                    headers: {
                      Authorization: `Bearer ${accessToken}`,
                    },
                  },
                );

                if (fileRes.ok) {
                  const fileData = await fileRes.json();
                  modifiedTime = fileData.modifiedTime;
                  thumbnailUrl = fileData.thumbnailLink;
                }
              } catch {}

              const inferredContentType = parentName.toLowerCase().includes('-short-') ? 'short' : 'video';

              const inferredPlaylistName = parentName.toLowerCase().includes('-playlist-')
                ? parentName.toLowerCase().replace('-playlist-', '')
                : null;

              files.push({
                id: doc.id,
                name: doc.name,
                originalName: doc.name, // Store original for reference
                parentName,
                size: doc.sizeBytes ? `${(doc.sizeBytes / 1024 / 1024).toFixed(1)} MB` : '—',
                sizeBytes: doc.sizeBytes,
                mimeType: doc.mimeType,
                modifiedTime,
                thumbnailUrl,
                contentType: inferredContentType,
                playlistName: inferredPlaylistName,
                inferred: {
                  contentType: true,
                  playlistName: !!inferredPlaylistName,
                },
              });

              // Update progress
              setProcessingProgress({ current: i + 1, total: data.docs.length });
            } catch (error) {
              console.error(`Error processing file ${doc.name}:`, error);
              // Continue with next file
            }
          }

          setSelectedFiles(files);
          setIsProcessing(false);
          setIsLoading(false);
        })
        .build();

      picker.setVisible(true);
    } catch (err) {
      console.error(err);
      alert('Google Drive access expired. Please reconnect.');
      setIsLoading(false);
      setIsProcessing(false);
    }
  };

  /* --------------------------------------------
   * Child callbacks
   * ------------------------------------------ */
  const handleRemoveFile = (id: string) => {
    setSelectedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleUpdateFile = (id: string, patch: Partial<SelectedFile>) => {
    setSelectedFiles((prev) =>
      prev.map((file) =>
        file.id === id
          ? {
              ...file,
              ...patch,
              inferred: {
                ...file.inferred,
                ...Object.keys(patch).reduce((acc, key) => {
                  acc[key as keyof SelectedFile['inferred']] = false;
                  return acc;
                }, {} as any),
              },
            }
          : file,
      ),
    );
  };

  const handleBulkSanitize = () => {
    let sanitizedCount = 0;

    setSelectedFiles((prev) =>
      prev.map((file) => {
        const sanitized = sanitizeFilename(file.name);
        if (sanitized !== file.name) {
          sanitizedCount++;
          return { ...file, name: sanitized };
        }
        return file;
      }),
    );

    if (sanitizedCount > 0) {
      alert(`Fixed ${sanitizedCount} filename${sanitizedCount !== 1 ? 's' : ''}`);
    } else {
      alert('All filenames are already valid!');
    }
  };

  /* --------------------------------------------
   * Submit / Cancel
   * ------------------------------------------ */
  const handleCancel = () => {
    setSelectedFiles([]);
    setSearchTerm('');
  };

  const handleSubmit = async () => {
    // Validate all filenames before submission
    const invalidFiles = selectedFiles.filter((f) => !validateFilename(f.name).isValid);

    if (invalidFiles.length > 0) {
      alert(
        `Cannot submit: ${invalidFiles.length} file(s) have invalid names. Please fix them first or use "Sanitize All Names".`,
      );
      return;
    }

    try {
      const res = await fetch('/api/import/import-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: selectedFiles.map((f) => ({
            gdriveFileId: f.id,
            name: f.name,
            originalName: f.originalName,
            parentName: f.parentName,
            contentType: f.contentType,
            playlistName: f.playlistName,
            sizeBytes: f.sizeBytes,
            mimeType: f.mimeType,
            modifiedTime: f.modifiedTime,
            thumbnailUrl: f.thumbnailUrl,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.error ?? 'Failed to create import job');
        return;
      }

      router.push(`/import/gdrive/${data.jobId}`);
    } catch (err) {
      console.error('Import submit failed:', err);
      alert(t('somethingWentWrong'));
    }
  };

  /* --------------------------------------------
   * Render
   * ------------------------------------------ */
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* File Processing Loader */}
      <FileProcessingLoader
        isVisible={isProcessing}
        filesProcessed={processingProgress.current}
        totalFiles={processingProgress.total}
      />

      <div className="flex-1 px-6 py-12">
        <div className="mx-auto max-w-7xl space-y-6">
          <ImportHeader />

          <SelectFromDriveButton onClick={handleSelectFromDrive} isLoading={isLoading} />

          <SearchFilterBar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            totalFiles={selectedFiles.length}
            filteredFiles={filteredFiles.length}
            onBulkSanitize={handleBulkSanitize}
          />

          <ValidationSummary files={selectedFiles} />

          <FileTable files={filteredFiles} onRemoveFile={handleRemoveFile} onUpdateFile={handleUpdateFile} />
        </div>
      </div>

      <StickySubmitBar fileCount={selectedFiles.length} onCancel={handleCancel} onSubmit={handleSubmit} />
    </div>
  );
}
