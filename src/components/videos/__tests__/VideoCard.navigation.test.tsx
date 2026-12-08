import { renderToStaticMarkup } from 'react-dom/server';
import type { ApiVideo } from '@/app/(protected)/videos/types';
import { VideoCard } from '../VideoCard';

let openCard: () => void;
const routerPush = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: routerPush }) }));
jest.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}));
jest.mock('@/i18n/dateFnsLocale', () => ({ getDateFnsLocale: () => undefined }));
jest.mock('@/components/videos/VideoCardMenu', () => ({ VideoCardMenu: () => null }));
jest.mock('@/components/shared/amanah', () => ({
  AmanahVideoCard: ({ onOpen }: { onOpen: () => void }) => {
    openCard = onOpen;
    return null;
  },
  AmanahShortsCard: ({ onClick }: { onClick: () => void }) => {
    openCard = onClick;
    return null;
  },
}));

const video: ApiVideo = {
  id: 10,
  postId: 42,
  title: 'Test video',
  description: null,
  thumbnail: null,
  duration: 30,
  createdAt: '2026-01-01T00:00:00Z',
  url: '/test-video.mp4',
  category: 'OTHER',
  uploader: { id: 'creator', name: 'Creator', username: 'creator', profilePhoto: null },
  channel: { id: 1, name: 'Channel', handle: 'channel', avatar: '', subscriberCount: 0, isSubscribedByMe: false },
  stats: { views: 0, comments: 0 },
  videoLikes: 0,
  likedByMe: false,
};

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
let pushState: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  pushState = jest.fn();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: new URL('https://amanah.example/feed?search=faith&tab=videos&player=shorts#saved-position'),
      history: { pushState },
    },
  });
});

afterEach(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});

it.each(['default', 'square', 'shorts'] as const)('opens a %s video without requesting a new feed page', (variant) => {
  const onResultOpen = jest.fn();
  renderToStaticMarkup(<VideoCard video={video} variant={variant} onResultOpen={onResultOpen} />);
  openCard();

  expect(routerPush).not.toHaveBeenCalled();
  expect(pushState).toHaveBeenCalledTimes(1);
  const url = new URL(pushState.mock.calls[0][2]);
  expect(url.pathname).toBe('/feed');
  expect(url.searchParams.get('post')).toBe('42');
  expect(url.searchParams.get('search')).toBe('faith');
  expect(url.searchParams.get('tab')).toBe('videos');
  expect(url.searchParams.get('player')).toBe(variant === 'shorts' ? 'shorts' : null);
  expect(url.hash).toBe('#saved-position');
  expect(onResultOpen).toHaveBeenCalledTimes(1);
});

it('supports older video responses without a postId', () => {
  renderToStaticMarkup(<VideoCard video={{ ...video, postId: null }} />);
  openCard();
  expect(new URL(pushState.mock.calls[0][2]).searchParams.get('post')).toBe('10');
});
