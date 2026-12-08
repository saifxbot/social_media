/**
 * BullMQ helpers used by admin media retry/cancel must target a stable job id
 * and remove waiting jobs / fail active ones.
 */

const mockAdd = jest.fn(async () => ({}));
const mockGetJob = jest.fn();
const mockGetJobs = jest.fn(async () => []);
const mockQueue = {
  add: mockAdd,
  getJob: mockGetJob,
  getJobs: mockGetJobs,
};

jest.mock('bullmq', () => ({
  Queue: jest.fn(() => mockQueue),
}));

jest.mock('../redisQueue', () => ({
  getRedisQueue: jest.fn(() => ({})),
}));

import {
  cancelVideoTranscodeJobs,
  queueVideoTranscode,
  videoTranscodeJobId,
} from '../videoQueue';

beforeEach(() => {
  jest.clearAllMocks();
  mockGetJob.mockResolvedValue(null);
  mockGetJobs.mockResolvedValue([]);
});

describe('videoTranscodeJobId', () => {
  it('is stable per video id', () => {
    expect(videoTranscodeJobId(42)).toBe('transcode-video-42');
  });
});

describe('queueVideoTranscode', () => {
  it('enqueues with deterministic jobId and replaces an existing job', async () => {
    const existing = { remove: jest.fn(async () => {}) };
    mockGetJob.mockResolvedValue(existing);

    await queueVideoTranscode(42, 'uploads/original-42.mp4');

    expect(mockGetJob).toHaveBeenCalledWith('transcode-video-42');
    expect(existing.remove).toHaveBeenCalled();
    expect(mockAdd).toHaveBeenCalledWith(
      'transcode',
      { type: 'transcode', videoId: 42, originalFile: 'uploads/original-42.mp4' },
      { jobId: 'transcode-video-42' },
    );
  });
});

describe('cancelVideoTranscodeJobs', () => {
  it('removes a waiting job and moveToFailed an active job', async () => {
    const waiting = {
      id: 'transcode-video-42',
      data: { videoId: 42 },
      getState: jest.fn(async () => 'waiting'),
      remove: jest.fn(async () => {}),
      moveToFailed: jest.fn(),
    };
    const activeLegacy = {
      id: 'auto-99',
      data: { videoId: 42 },
      getState: jest.fn(async () => 'active'),
      remove: jest.fn(),
      moveToFailed: jest.fn(async () => {}),
    };

    mockGetJob.mockResolvedValue(waiting);
    mockGetJobs.mockResolvedValue([waiting, activeLegacy]);

    const cancelled = await cancelVideoTranscodeJobs(42);

    expect(waiting.remove).toHaveBeenCalled();
    expect(activeLegacy.moveToFailed).toHaveBeenCalledWith(
      expect.any(Error),
      'admin-cancel',
      true,
    );
    expect(cancelled).toBe(2);
  });

  it('skips completed/failed jobs', async () => {
    const done = {
      id: 'transcode-video-7',
      data: { videoId: 7 },
      getState: jest.fn(async () => 'completed'),
      remove: jest.fn(),
      moveToFailed: jest.fn(),
    };
    mockGetJob.mockResolvedValue(done);
    mockGetJobs.mockResolvedValue([]);

    expect(await cancelVideoTranscodeJobs(7)).toBe(0);
    expect(done.remove).not.toHaveBeenCalled();
    expect(done.moveToFailed).not.toHaveBeenCalled();
  });
});
