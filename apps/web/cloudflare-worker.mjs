import next from './.open-next/worker.js';

const connectionHeaders = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
];

function unavailable(status, message) {
  return Response.json(
    { error: { code: 'API_UNAVAILABLE', message } },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export default {
  async fetch(request, env, context) {
    const incoming = new URL(request.url);
    if (incoming.pathname !== '/api' && !incoming.pathname.startsWith('/api/')) {
      return next.fetch(request, env, context);
    }

    let upstream;
    try {
      upstream = new URL(env.API_INTERNAL_URL);
      const local =
        upstream.protocol === 'http:' &&
        upstream.hostname === '127.0.0.1' &&
        incoming.hostname === '127.0.0.1';
      if (
        (!local && upstream.protocol !== 'https:') ||
        upstream.origin === incoming.origin ||
        upstream.username ||
        upstream.password ||
        upstream.pathname !== '/' ||
        upstream.search ||
        upstream.hash
      )
        throw new Error('Invalid API origin');
    } catch {
      return unavailable(503, 'The Gather API origin is not configured.');
    }

    upstream.pathname = incoming.pathname;
    upstream.search = incoming.search;
    const headers = new Headers(request.headers);
    for (const name of connectionHeaders) headers.delete(name);
    headers.delete('host');
    headers.delete('forwarded');
    headers.delete('x-forwarded-for');
    headers.delete('x-forwarded-host');
    headers.delete('x-forwarded-proto');

    try {
      // Stream the original body, including Cashfree webhook bytes and upload bodies.
      return await fetch(upstream, {
        method: request.method,
        headers,
        body: request.body,
        redirect: 'manual',
        cache: 'no-store',
      });
    } catch {
      return unavailable(502, 'The Gather API could not be reached.');
    }
  },
};
