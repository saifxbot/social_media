let pickerPromise: Promise<void> | null = null;

export function loadGooglePicker() {
  if (pickerPromise) return pickerPromise;

  pickerPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.onload = () => {
      window.gapi.load('picker', resolve);
    };
    document.body.appendChild(script);
  });

  return pickerPromise;
}
