import { objects } from '../dist/demo-data.js';
import { buildDecisionPayload } from '../dist/decision-questions.js';

const endpoint = 'https://api.zoom.us/v2/aiservices/decisions/decide';
export function createZoomAdapter(env, fetchRequest = request => fetch(request)) {
  const key = env.ZOOM_DECISIONS_API_KEY?.trim();
  return {
    available: Boolean(key),
    async decide({ demo, text, image }) {
      if (!key) throw new Error('Live Zoom integration is awaiting configuration.');
      const payload = buildDecisionPayload({ demo, text, image });
      const request = new Request(endpoint, {
        method: 'POST',
        headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        redirect: 'manual',
        signal: AbortSignal.timeout(15000)
      });
      const started = performance.now();
      let response, body;
      try {
        response = await fetchRequest(request);
        body = await response.text();
      } catch (error) {
        console.error('Zoom Decisions transport failed', { demo, kind: error?.name });
        throw error;
      }
      const latencyMs = performance.now() - started;
      if (!response.ok) {
        let reason;
        try {
          const reported = JSON.parse(body)?.reason;
          if (typeof reported === 'string' && /^[A-Z_]{3,48}$/.test(reported)) reason = reported;
        } catch { /* Some errors have no JSON body. */ }
        console.error('Zoom Decisions rejected the request', { demo, status: response.status, reason });
        const error = new Error('Zoom request failed.');
        error.zoomStatus = response.status;
        throw error;
      }
      let data;
      try { data = JSON.parse(body); } catch {
        console.error('Zoom Decisions response was not JSON', { demo, status: response.status });
        throw new Error('Invalid Zoom response.');
      }
      if (!Array.isArray(data?.answers)) {
        console.error('Zoom Decisions response had no answers', { demo, status: response.status });
        throw new Error('Invalid Zoom response.');
      }
      const values = payload.questions.map(question => {
        const matches = data.answers.filter(answer => answer?.name === question.name);
        const answer = matches[0];
        if (matches.length !== 1 || answer?.type !== 'choice' || !question.choices.some(option => option.value === answer.choice)) {
          console.error('Zoom Decisions returned an invalid or declined answer', {
            demo, question: question.name, matches: matches.length, refused: answer?.type === 'refusal'
          });
          throw new Error('Zoom returned an invalid or declined decision.');
        }
        return answer.choice;
      });
      const decision = demo === 'act'
        ? { label: 'Sorted', assignments: objects.map(({ id }, index) => ({ id, bin: values[index] })) }
        : { label: values[0] };
      return { mode: 'live', decision, latencyMs };
    }
  };
}
