/**
 * Amanah Ads conversion pixel (browser).
 * Usage:
 *   amanahAds('init', 'PIXEL_PUBLIC_KEY');
 *   amanahAds('track', 'PURCHASE', { value: 19.99, currency: 'USD' });
 */
(function (window, document) {
  var q = (window.amanahAds && window.amanahAds.q) || [];

  // Derive the POST target from wherever this script was actually loaded from — the pixel
  // is embedded on the advertiser's own (cross-origin) site, so a relative path here would
  // resolve against their domain instead of Amanah's. document.currentScript is reliable
  // because it's read synchronously during this script's own top-level execution.
  function resolveEndpoint() {
    try {
      var src = document.currentScript && document.currentScript.src;
      if (src) return new URL(src).origin + '/api/ads/conversions';
    } catch (e) {}
    return '/api/ads/conversions'; // same-origin fallback (e.g. local testing)
  }

  var state = { pixelKey: null, endpoint: resolveEndpoint() };

  function getClickToken() {
    try {
      var params = new URLSearchParams(window.location.search);
      return params.get('amanah_click') || null;
    } catch (e) {
      return null;
    }
  }

  function track(eventType, payload) {
    if (!state.pixelKey) return;
    payload = payload || {};
    var body = {
      pixelKey: state.pixelKey,
      eventType: eventType || 'CUSTOM',
      eventName: payload.eventName || null,
      value: payload.value != null ? Number(payload.value) : null,
      currency: payload.currency || 'USD',
      clickToken: payload.clickToken || getClickToken(),
      metadata: payload.metadata || null,
    };
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(state.endpoint, new Blob([JSON.stringify(body)], { type: 'application/json' }));
        return;
      }
    } catch (e) {}
    fetch(state.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
      credentials: 'omit',
    }).catch(function () {});
  }

  function amanahAds(cmd) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (cmd === 'init') {
      state.pixelKey = args[0];
      return;
    }
    if (cmd === 'track') {
      track(args[0], args[1]);
      return;
    }
  }

  amanahAds.q = q;
  window.amanahAds = amanahAds;

  for (var i = 0; i < q.length; i++) {
    amanahAds.apply(null, q[i]);
  }
})(window, document);
