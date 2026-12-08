export async function register() {
  // Empty register hook for fast startup
  // Event producers connect lazily when an event is sent. Keeping startup
  // side-effect free prevents unavailable analytics infrastructure from
  // blocking the entire web server, including authentication routes.
}

export async function onRequestError(err: Error) {
  console.error('Request error:', err);
}
