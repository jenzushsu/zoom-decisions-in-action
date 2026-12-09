import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { samples, objects } from '../dist/demo-data.js';
import { buildServer } from '../server/index.js';
import { createZoomAdapter } from '../server/zoom.js';

function request(server, method, url, body) {
  return new Promise(resolve => {
    const req = Object.assign(Readable.from(body == null ? [] : [JSON.stringify(body)]), {
      method, url, headers: { 'content-type': 'application/json' }
    });
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers; return this; },
      end(data) { resolve({ status: this.status, headers: this.headers, body: String(data) }); }
    };
    server.emit('request', req, res);
  });
}

test('Node serves the app and blocks unconfigured live calls', async () => {
  const server = buildServer({});
  assert.match((await request(server, 'GET', '/')).body, /Decisions in Action/);
  assert.equal((await request(server, 'GET', '/.env')).status, 404);
  assert.deepEqual(JSON.parse((await request(server, 'GET', '/api/config')).body), {
    liveAvailable: false, accessCodeRequired: false, walkthroughEnabled: false
  });
  const withWalkthrough = buildServer({ ZOOM_DECISIONS_API_KEY: 'test-only', WALKTHROUGH_ENABLED: 'true' });
  assert.deepEqual(JSON.parse((await request(withWalkthrough, 'GET', '/api/config')).body), {
    liveAvailable: true, accessCodeRequired: false, walkthroughEnabled: true
  });
  const input = { demo: 'route', text: samples.route[0] };
  assert.equal((await request(server, 'POST', '/api/decide', { ...input, mode: 'simulation' })).status, 400);
  assert.equal((await request(server, 'POST', '/api/decide', { ...input, mode: 'live' })).status, 503);
  assert.equal((await request(server, 'POST', '/api/decide', { demo: 'route', text: '', mode: 'live' })).status, 400);
});

test('live Zoom requests follow the documented text and image contracts', async () => {
  const image = 'data:image/png;base64,AAAA';
  const zoom = createZoomAdapter({ ZOOM_DECISIONS_API_KEY: 'test-only' }, async request => {
    assert.equal(request.url, 'https://api.zoom.us/v2/aiservices/decisions/decide');
    assert.equal(request.headers.get('x-api-key'), 'test-only');
    assert.equal(request.redirect, 'manual');
    const payload = await request.json();
    if (payload.questions[0].name === 'inbox') {
      assert.equal(payload.input, samples.route[2]);
      assert.equal(payload.enable_image_input, undefined);
    } else {
      assert.deepEqual(payload.input, [{ role: 'user', content: [
        { type: 'input_text', text: samples.see[2] },
        { type: 'input_image', image_url: image }
      ] }]);
      assert.equal(payload.enable_image_input, true);
    }
    await new Promise(resolve => setTimeout(resolve, 15));
    const name = payload.questions[0].name;
    return Response.json({ answers: [{ name, type: 'choice', choice: name === 'inbox' ? 'Billing' : 'Spoiled' }] });
  });
  const result = await zoom.decide({ demo: 'route', text: samples.route[2] });
  assert.deepEqual(result.decision, { label: 'Billing' });
  assert.equal(result.mode, 'live');
  assert.ok(result.latencyMs >= 10);
  assert.doesNotMatch(JSON.stringify(result), /test-only/);
  assert.deepEqual((await zoom.decide({ demo: 'see', text: samples.see[2], image })).decision, { label: 'Spoiled' });
});

test('live sorter maps answers by object ID and rejects refused decisions', async () => {
  let refuse = false;
  const zoom = createZoomAdapter({ ZOOM_DECISIONS_API_KEY: 'test-only' }, async request => {
    const payload = await request.json();
    assert.equal(payload.questions.length, 6);
    const answers = payload.questions.map(({ name }) => ({ name, type: 'choice', choice: 'A' })).reverse();
    if (refuse) answers[0].type = 'refusal';
    return Response.json({ answers });
  });
  const input = { demo: 'act', text: samples.act[0], image: 'data:image/png;base64,AAAA' };
  assert.deepEqual((await zoom.decide(input)).decision.assignments, objects.map(({ id }) => ({ id, bin: 'A' })));
  refuse = true;
  await assert.rejects(zoom.decide(input), /invalid or declined/);
});

test('the browser adapter sends live requests and reports a missing endpoint', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (url === './api/config') return new Response(null, { status: 404 });
    assert.equal(url, './api/decide');
    assert.deepEqual(JSON.parse(options.body), { mode: 'live', demo: 'route', text: samples.route[0] });
    return Response.json({ error: 'Enter an access code.' }, { status: 403 });
  };
  try {
    const adapter = await import('../dist/adapter.js');
    assert.equal(await adapter.decisionConfig(), null);
    await assert.rejects(adapter.decide({ demo: 'route', text: samples.route[0] }), { status: 403 });
  } finally {
    globalThis.fetch = original;
  }
});

test('fruit inspector can return no identifiable fruit for an unrelated image', async () => {
  const image = 'data:image/png;base64,AAAA';
  const zoom = createZoomAdapter({ ZOOM_DECISIONS_API_KEY: 'test-only' }, async request => {
    const payload = await request.json();
    const question = payload.questions[0];
    assert.match(question.instructions, /even if the description mentions fruit/);
    assert.ok(question.choices.some(option => option.value === 'No identifiable fruit'));
    return Response.json({ answers: [{ type: 'choice', name: 'condition', choice: 'No identifiable fruit' }] });
  });
  const result = await zoom.decide({ demo: 'see', text: 'Ripe banana', image });
  assert.deepEqual(result.decision, { label: 'No identifiable fruit' });
});
