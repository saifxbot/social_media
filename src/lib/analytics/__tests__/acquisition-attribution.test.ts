import { getAcquisitionAttribution } from '../acquisition-attribution';

describe('acquisition attribution', () => {
  it('uses a normalized UTM source and campaign without capturing arbitrary query values', () => {
    expect(
      getAcquisitionAttribution(
        '?utm_source=Newsletter&utm_campaign=Autumn_26&email=private',
        '',
        'https://amanah.dev',
      ),
    ).toEqual({
      acquisition_source: 'newsletter',
      acquisition_campaign: 'autumn_26',
    });
  });

  it('falls back to an external referrer hostname, then direct', () => {
    expect(getAcquisitionAttribution('', 'https://www.Search.com/path?private=1', 'https://amanah.dev')).toEqual({
      acquisition_source: 'search.com',
    });
    expect(getAcquisitionAttribution('', 'https://amanah.dev/feed', 'https://amanah.dev')).toEqual({
      acquisition_source: 'direct',
    });
  });

  it('rejects malformed source tokens and raw referrer URLs', () => {
    expect(getAcquisitionAttribution('?utm_source=bad%20source', 'javascript:bad', 'https://amanah.dev')).toEqual({
      acquisition_source: 'direct',
    });
    expect(
      getAcquisitionAttribution('?utm_source=valid&utm_campaign=bad%20campaign', '', 'https://amanah.dev'),
    ).toEqual({
      acquisition_source: 'valid',
      acquisition_campaign: undefined,
    });
  });
});
