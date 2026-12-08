import { markVideoTranscodesFailed, truncateFailureReason } from '../persistTranscodeFailure';

describe('truncateFailureReason', () => {
  it('uses Error.message and truncates long text', () => {
    expect(truncateFailureReason(new Error('boom'))).toBe('boom');
    expect(truncateFailureReason('x'.repeat(3000)).length).toBe(2000);
  });
});

describe('markVideoTranscodesFailed', () => {
  it('updates existing PENDING/PROCESSING rows', async () => {
    const updateMany = jest.fn(async () => ({ count: 2 }));
    const createMany = jest.fn();
    await markVideoTranscodesFailed(
      { videoTranscode: { updateMany, createMany } },
      9,
      'ffmpeg exited',
    );
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: 'FAILED', failureReason: 'ffmpeg exited' },
      }),
    );
    expect(createMany).not.toHaveBeenCalled();
  });

  it('creates placeholder FAILED rows when none were in flight', async () => {
    const updateMany = jest.fn(async () => ({ count: 0 }));
    const createMany = jest.fn(async () => ({}));
    await markVideoTranscodesFailed(
      { videoTranscode: { updateMany, createMany } },
      9,
      'disk full',
    );
    expect(createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ videoId: 9, quality: 'P720', status: 'FAILED', failureReason: 'disk full' }),
        ]),
      }),
    );
  });
});
