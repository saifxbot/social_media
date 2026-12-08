import { renderToStaticMarkup } from 'react-dom/server';
import messages from '@/locales/en.json';

// next-intl ships ESM only, which this Jest setup doesn't transform; serve the real English strings.
jest.mock('next-intl', () => ({
  useTranslations: () => (key: string) => (jest.requireActual('@/locales/en.json') as any).videos[key],
}));

import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';
import { AmanahVideoCard } from '@/components/shared/amanah/amanah-cards/AmanahVideoCard';
import { AmanahShortsCard } from '@/components/shared/amanah/amanah-cards/AmanahShortsCard';

const t = messages.videos;

describe('VideoPolicyThumbnailOverlay', () => {
  it('renders nothing for a normal video', () => {
    expect(renderToStaticMarkup(<VideoPolicyThumbnailOverlay />)).toBe('');
    expect(
      renderToStaticMarkup(<VideoPolicyThumbnailOverlay policy={{ isAgeRestricted: false, isSensitive: false }} />),
    ).toBe('');
  });

  it('blurs and labels an age-restricted video', () => {
    const html = renderToStaticMarkup(<VideoPolicyThumbnailOverlay policy={{ isAgeRestricted: true }} />);
    expect(html).toContain('backdrop-blur-xl');
    expect(html).toContain(t.ageRestrictedBadge);
    expect(html).not.toContain(t.sensitiveBadge);
  });

  it('blurs and labels a sensitive video', () => {
    const html = renderToStaticMarkup(<VideoPolicyThumbnailOverlay policy={{ isSensitive: true }} />);
    expect(html).toContain('backdrop-blur-xl');
    expect(html).toContain(t.sensitiveBadge);
  });

  it('shows both labels when both apply', () => {
    const html = renderToStaticMarkup(
      <VideoPolicyThumbnailOverlay policy={{ isAgeRestricted: true, isSensitive: true }} />,
    );
    expect(html).toContain(t.ageRestrictedBadge);
    expect(html).toContain(t.sensitiveBadge);
  });
});

describe('video cards', () => {
  it('AmanahVideoCard shows the overlay only when the policy calls for it', () => {
    expect(renderToStaticMarkup(<AmanahVideoCard thumbnail="t.jpg" title="v" />)).not.toContain('backdrop-blur-xl');
    expect(
      renderToStaticMarkup(<AmanahVideoCard thumbnail="t.jpg" title="v" policy={{ isSensitive: true }} />),
    ).toContain(t.sensitiveBadge);
  });

  it('AmanahShortsCard shows the overlay only when the policy calls for it', () => {
    expect(renderToStaticMarkup(<AmanahShortsCard thumbnail="t.jpg" title="s" />)).not.toContain('backdrop-blur-xl');
    expect(
      renderToStaticMarkup(<AmanahShortsCard thumbnail="t.jpg" title="s" policy={{ isAgeRestricted: true }} />),
    ).toContain(t.ageRestrictedBadge);
  });
});
