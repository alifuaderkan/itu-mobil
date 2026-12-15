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
      // Bodies come pre-signed by CI (scripts/ota-publish.mjs); the worker holds no key.
      const m = await env.OTA.getWithMetadata(`m:${rt}`);
      if (m.value) return part('manifest', m.value, m.metadata?.sig);
      const d = await env.OTA.getWithMetadata('d:none');
      return part('directive', d.value ?? JSON.stringify({ type: 'noUpdateAvailable' }), d.metadata?.sig);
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
function part(name, json, sig) {
  const b = `ota-${crypto.randomUUID()}`;
  const head = `Content-Type: application/json; charset=utf-8\r\nContent-Disposition: form-data; name="${name}"\r\n${sig ? `expo-signature: ${sig}\r\n` : ''}`;
  const body = `--${b}\r\n${head}\r\n${json}\r\n--${b}--\r\n`;
  return new Response(body, {
    headers: {
      'content-type': `multipart/mixed; boundary=${b}`,
      'expo-protocol-version': '1',
      'expo-sfv-version': '0',
      'cache-control': 'private, max-age=0',
    },
  });
}
