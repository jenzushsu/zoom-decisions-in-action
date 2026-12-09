const accessPath = '/access';

async function readAccessInput(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  let body = '';
  const decoder = new TextDecoder();
  for await (const chunk of request.body ?? []) {
    body += decoder.decode(chunk, { stream: true });
    if (body.length > 512) return null;
  }
  try { return JSON.parse(body + decoder.decode()); } catch { return null; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname: path } = url;
    const key = env.ZOOM_DECISIONS_API_KEY?.trim();
    try {
      const unlocked = await hasAccessSession(env, request.headers.get('cookie'));
      if (path === '/api/access/redeem') {
        if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) {
          return apiResponse(403, { error: 'Open the access page to continue.' });
        }
        if (!env.ACCESS_CODE?.trim() || !env.ACCESS_CODE_SESSION_SECRET) {
          return apiResponse(503, { error: 'Demo access is temporarily unavailable.' });
        }
        const input = await readAccessInput(request);
        const cookie = await redeemAccessCode(env, input?.code);
        if (!cookie) return apiResponse(400, { error: 'That code doesn’t match. Check it and try again.' });
        const response = apiResponse(200, { unlocked: true });
        response.headers.set('Set-Cookie', cookie);
        return response;
      }
      if (path.startsWith('/api/')) {
        if (path === '/api/config' && request.method === 'GET') {
          return apiResponse(200, { liveAvailable: Boolean(key) && unlocked, accessCodeRequired: Boolean(key) && !unlocked });
        }
        return handleApi({
          path, method: request.method, contentType: request.headers.get('content-type'), stream: request.body
        }, createZoomAdapter(unlocked ? env : {}), Boolean(key) && !unlocked);
      }
      const home = path === '/' || path === '/index.html';
      const normalizedPath = path === accessPath || (home && !unlocked) ? '/access.html' : home ? '/index.html' : path;
      if (!Object.hasOwn(siteAssets, normalizedPath) || !['GET', 'HEAD'].includes(request.method)) {
        return new Response('Not found.', { status: 404 });
      }
      const [type, bytes] = siteAssets[normalizedPath];
      return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(bytes), char => char.charCodeAt(0)), {
        headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }
      });
    } catch {
      return apiResponse(503, { error: 'Access services are temporarily unavailable.' });
    }
  }
};
