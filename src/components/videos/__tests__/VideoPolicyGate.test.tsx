import { renderToStaticMarkup } from 'react-dom/server';
import messages from '@/locales/en.json';

// next-intl ships ESM only, which this Jest setup doesn't transform; serve the real English strings.
jest.mock('next-intl', () => ({
  useTranslations: () => (key: string) => (jest.requireActual('@/locales/en.json') as any).videos[key],
}));

import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

const t = messages.videos;
const PLAYER = 'THE-PLAYER';

function render(policy: Partial<VideoPolicy>) {
  return renderToStaticMarkup(
    <VideoPolicyGate policy={policy} thumbnail="thumb.jpg">
      <div>{PLAYER}</div>
    </VideoPolicyGate>,
  );
}

const decode = (html: string) => html.replace(/&#x27;/g, "'");

describe('VideoPolicyGate', () => {
  it('renders the player directly when there is no policy', () => {
    expect(render({})).toContain(PLAYER);
    expect(render({ isAgeRestricted: false, isSensitive: false, ageGate: 'NONE' })).toContain(PLAYER);
  });

  it('shows a blocked notice with no way through for a minor', () => {
    const html = decode(render({ isAgeRestricted: true, ageGate: 'BLOCKED' }));
    expect(html).toContain(t.ageRestrictedBlockedDesc);
    expect(html).not.toContain(t.ageRestrictedConfirm);
    expect(html).not.toContain(PLAYER);
  });

  it('asks a viewer of unknown age to confirm before mounting the player', () => {
    const html = decode(render({ isAgeRestricted: true, ageGate: 'CONFIRM' }));
    expect(html).toContain(t.ageRestrictedConfirmDesc);
    expect(html).toContain(t.ageRestrictedConfirm);
    expect(html).not.toContain(PLAYER);
  });

  it('blurs a sensitive video until revealed', () => {
    const html = render({ isSensitive: true, ageGate: 'NONE' });
    expect(html).toContain(t.sensitiveDesc);
    expect(html).toContain(t.sensitiveReveal);
    expect(html).toContain('blur-2xl');
    expect(html).not.toContain(PLAYER);
  });

  it('shows the age gate before the sensitive blur when both apply', () => {
    const html = decode(render({ isAgeRestricted: true, isSensitive: true, ageGate: 'CONFIRM' }));
    expect(html).toContain(t.ageRestrictedConfirm);
    expect(html).not.toContain(t.sensitiveReveal);
  });
});
