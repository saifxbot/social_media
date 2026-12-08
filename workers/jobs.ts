// Job types
export interface IndexPostJob {
  type: 'index';
  postId: number;
}

export interface UpdatePostJob {
  type: 'update';
  postId: number;
}

export interface DeletePostJob {
  type: 'delete';
  postId: number;
}

export interface TranscodeVideoJob {
  type: 'transcode';
  videoId: number;
  originalFile: string;
}

export type ImportVideoJob = {
  type: 'import_video';
  importJobId: number;
  importJobFileId: number;
};
