jest.mock('react', () => ({ useCallback: (callback: unknown) => callback }));
jest.mock('@/lib/event-tracker', () => ({ trackEvent: jest.fn() }));

const { trackEvent } = require('@/lib/event-tracker') as typeof import('@/lib/event-tracker');
const { useSearchTracking } = require('@/hooks/useSearchTracking') as typeof import('@/hooks/useSearchTracking');
const mockedTrackEvent = trackEvent as jest.Mock;

describe('search result telemetry', () => {
  beforeEach(() => mockedTrackEvent.mockReset());

  it('emits versioned impression and click events with the same search-result identity', () => {
    const tracking = useSearchTracking({ userId: 'user-1', context: 'channels_page' });
    tracking.trackSearchResultImpression({
      searchId: 'search-1',
      resultPosition: 2,
      resultContentId: '42',
      resultType: 'channel',
    });
    tracking.trackSearchResultClicked({
      query: 'science',
      searchId: 'search-1',
      resultPosition: 2,
      resultContentId: '42',
      resultType: 'channel',
    });
    expect(mockedTrackEvent).toHaveBeenCalledTimes(2);
    expect(mockedTrackEvent.mock.calls[0][0]).toMatchObject({
      event_name: 'SearchResultImpression',
      user_id: 'user-1',
      content_id: '42',
      properties: {
        search_id: 'search-1',
        result_content_id: '42',
        result_type: 'channel',
        context: 'channels_page',
        metric_version: 1,
      },
    });
    expect(mockedTrackEvent.mock.calls[1][0]).toMatchObject({
      event_name: 'SearchResultClicked',
      properties: { search_id: 'search-1', result_content_id: '42', metric_version: 1 },
    });
  });
});
