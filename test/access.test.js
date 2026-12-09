import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasAccessSession, redeemAccessCode } from '../server/access.js';

const environment = {
  ACCESS_CODE: 'sample-visitor-code',
  ACCESS_CODE_SESSION_SECRET: 'test-only-signing-secret',
  ZOOM_DECISIONS_API_KEY: 'test-only',
  WALKTHROUGH_ENABLED: 'true'
};

test('shared code can be reused and signed sessions expire or fail verification', async () => {
  const now = 1_765_000_000_000;
  const cookies = await Promise.all([0, 1].map(offset => redeemAccessCode(environment, environment.ACCESS_CODE, now + offset)));
  assert.ok(cookies.every(cookie => /HttpOnly; Secure; SameSite=Lax/.test(cookie)));
  assert.equal(await redeemAccessCode(environment, 'wrong', now), null);
  assert.equal(await hasAccessSession(environment, cookies[0], now + 1), true);
  const tampered = cookies[0].replace(/([a-f0-9]);/, (_, digit) => (digit === '0' ? '1;' : '0;'));
  assert.equal(await hasAccessSession(environment, tampered, now + 1), false);
  assert.equal(await hasAccessSession(environment, cookies[0], now + 3_600_000), false);
  assert.equal(await hasAccessSession({ ...environment, ACCESS_CODE: 'new-code' }, cookies[0], now + 1), false);
  assert.equal(await redeemAccessCode({ ACCESS_CODE: environment.ACCESS_CODE }, environment.ACCESS_CODE, now), null);
});

test('hosted live demos require a shared code and automatic onboarding remains available', async () => {
  const source = await readFile(new URL('../dist/server/index.js', import.meta.url), 'utf8');
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const origin = 'https://decisions.example';
  const send = (path, options = {}) => worker.fetch(new Request(origin + path, options), environment);
  const post = (body, headers = {}) => ({
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });

  const page = await send('/');
  assert.equal(page.status, 200);
  const markup = await page.text();
  assert.match(markup, /Enter your access code/);
  assert.doesNotMatch(markup, /id="tabs"/);
  assert.match(await (await send('/index.html')).text(), /Enter your access code/);
  const app = await (await send('/app.js')).text();
  assert.match(app, /request\.image = captureObjects\(stage\)/);
  assert.doesNotMatch(app, /Capture PNG/);
  const tour = await send('/driver-tour.js');
  assert.match(tour.headers.get('content-type'), /text\/javascript/);
  assert.match(await tour.text(), /driver-1\.14\.0\.js/);
  assert.match((await send('/driver-1.14.0.css')).headers.get('content-type'), /text\/css/);
  const definitions = await send('/decision-questions.js');
  assert.match(definitions.headers.get('content-type'), /text\/javascript/);
  assert.match(await definitions.text(), /export function buildDecisionPayload/);
  assert.match(await (await send('/request-inspector.js')).text(), /buildDecisionPayload/);
  assert.match(await (await send('/driver-1.14.0-license.txt')).text(), /MIT License/);

  const welcome = await send('/access');
  assert.equal(welcome.status, 200);
  assert.match(await welcome.text(), /Open demos/);
  assert.match(await (await send('/access-page.js')).text(), /assign\('\/'\)/);

  assert.deepEqual(await (await send('/api/config')).json(), {
    liveAvailable: false, accessCodeRequired: true, walkthroughEnabled: false
  });
  assert.equal((await send('/api/access/issue', post({}))).status, 404);
  assert.equal((await send('/api/decide', post({ mode: 'simulation', demo: 'route', text: 'Route me.' }))).status, 400);
  assert.equal((await send('/api/decide', post({ mode: 'live', demo: 'route', text: 'Route me.' }))).status, 403);
  assert.equal((await send('/api/access/redeem', post({ code: 'wrong' }))).status, 400);

  const code = environment.ACCESS_CODE;
  assert.equal((await send('/api/access/redeem', post({ code }, { Origin: 'https://elsewhere.example' }))).status, 403);
  for (let visitor = 0; visitor < 2; visitor++) {
    const redeem = await send('/api/access/redeem', post({ code }));
    assert.equal(redeem.status, 200);
    const headers = { Cookie: redeem.headers.get('Set-Cookie').split(';')[0] };
    assert.deepEqual(await (await send('/api/config', { headers })).json(), {
      liveAvailable: true, accessCodeRequired: false, walkthroughEnabled: true
    });
    const demos = await (await send('/', { headers })).text();
    assert.match(demos, /id="tabs"/);
    assert.doesNotMatch(demos, /Live Zoom API|Enter your access code/);
  }
});
