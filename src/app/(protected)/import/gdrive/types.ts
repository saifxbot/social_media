export interface SelectedFile {
  id: string;
  name: string;
  originalName?: string; // Store original name for reference
  parentName: string;
  size: string;
  sizeBytes?: number;
  contentType: 'video' | 'short';
  playlistName: string | null;
  mimeType?: string;
  modifiedTime?: string;
  thumbnailUrl?: string;
  duration?: string;
  inferred: {
    contentType: boolean;
    playlistName: boolean;
  };
}
