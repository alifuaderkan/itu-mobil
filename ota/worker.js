// expo-updates server (protocol v1) for İTÜ'm. CI (app/scripts/ota-publish.mjs) writes to KV:
//   m:<runtimeVersion> → manifest JSON of the latest JS-only update for that native build
//   a:<md5>            → asset bytes (bundle, images, fonts), content type in KV metadata
// GET /manifest → that manifest (or "no update"), GET /a/<md5> → the asset.

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method !== 'GET') return new Response('method not allowed', { status: 405 });

    if (url.pathname === '/manifest') {
      if ((req.headers.get('expo-platform') ?? url.searchParams.get('platform')) !== 'android') {
        return new Response('android only', { status: 400 });
      }
      const rt = req.headers.get('expo-runtime-version') ?? url.searchParams.get('runtime-version');
      if (!rt || !/^[\w.-]{1,128}$/.test(rt)) return new Response('bad runtime version', { status: 400 });
      const manifest = await env.OTA.get(`m:${rt}`);
      return manifest ? part('manifest', manifest) : part('directive', JSON.stringify({ type: 'noUpdateAvailable' }));
    }

    const m = /^\/a\/([0-9a-f]{32})$/.exec(url.pathname);
    if (m) {
      const { value, metadata } = await env.OTA.getWithMetadata(`a:${m[1]}`, { type: 'stream' });
      if (!value) return new Response('not found', { status: 404 });
      return new Response(value, {
        headers: { 'content-type': metadata?.contentType ?? 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' },
      });
    }
    return new Response('not found', { status: 404 });
  },
};

// One-part multipart/mixed body, the shape expo-updates expects for protocol v1.
function part(name, json) {
  const b = `ota-${crypto.randomUUID()}`;
  const body = `--${b}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${json}\r\n--${b}--\r\n`;
  return new Response(body, {
    headers: {
      'content-type': `multipart/mixed; boundary=${b}`,
      'expo-protocol-version': '1',
      'expo-sfv-version': '0',
      'cache-control': 'private, max-age=0',
    },
  });
}
