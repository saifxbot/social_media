-- Media files are looked up by their stored path: every post render finds the video for a post's
-- media (toGetPost), and saving or deleting a post checks who else uses its files.
CREATE INDEX "Video_originalFile_idx" ON "Video"("originalFile");

CREATE INDEX "Video_videoFileName_idx" ON "Video"("videoFileName");

CREATE INDEX "VideoTranscode_filePath_idx" ON "VideoTranscode"("filePath");

CREATE INDEX "VisualMedia_fileName_idx" ON "VisualMedia"("fileName");
