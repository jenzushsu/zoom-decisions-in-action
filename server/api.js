export function apiResponse(status, body) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleApi({ path, method, contentType, stream }, zoom, { accessCodeRequired = false, walkthroughEnabled = false } = {}) {
  if (path === '/api/config' && method === 'GET') {
    return apiResponse(200, { liveAvailable: zoom.available, accessCodeRequired, walkthroughEnabled });
  }
  if (path !== '/api/decide' || method !== 'POST') return apiResponse(404, { error: 'Not found.' });
  if (!contentType?.startsWith('application/json')) return apiResponse(415, { error: 'Expected JSON.' });
  let input;
  try {
    const chunks = [];
    let bytes = 0;
    const decoder = new TextDecoder();
    for await (const chunk of stream ?? []) {
      const data = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk;
      bytes += data.byteLength;
      if (bytes > 2_000_000) return apiResponse(413, { error: 'Request is too large.' });
      chunks.push(decoder.decode(data, { stream: true }));
    }
    chunks.push(decoder.decode());
    input = JSON.parse(chunks.join(''));
    if (!['route', 'see', 'react', 'act'].includes(input?.demo) ||
        input.mode !== 'live' ||
        typeof input.text !== 'string' || input.text.length > 1000 ||
        (input.image != null && (typeof input.image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(input.image)))) {
      throw new Error('Invalid decision input.');
    }
    if (!input.text.trim() && !(input.demo === 'see' && input.image)) throw new Error('Enter text or select a fruit image.');
  } catch (error) {
    return apiResponse(400, { error: error instanceof SyntaxError ? 'Invalid JSON.' : error.message });
  }
  if (accessCodeRequired) return apiResponse(403, { error: 'Enter an access code to use the live Zoom API.' });
  if (!zoom.available) return apiResponse(503, { error: 'Live Zoom integration is awaiting configuration.' });
  try {
    return apiResponse(200, await zoom.decide({
      demo: input.demo, text: input.text.trim(), image: ['see', 'act'].includes(input.demo) ? input.image : undefined
    }));
  } catch (error) {
    const message = {
      401: 'Zoom rejected the API key.',
      403: 'Check that the API key has Decisions access.',
      429: 'Zoom rate limit reached. Try again shortly.'
    }[error.zoomStatus] ?? 'The live Zoom request failed.';
    return apiResponse(502, { error: message });
  }
}
