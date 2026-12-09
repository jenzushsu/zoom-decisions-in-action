export async function decisionConfig() {
  try {
    const response = await fetch('./api/config', { cache: 'no-store' });
    if (response.ok) return await response.json();
  } catch { /* The decision endpoint is unavailable. */ }
  return null;
}

export async function decide({ demo, text, image }) {
  const response = await fetch('./api/decide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'live', demo, text, image })
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || 'Decision request failed.');
    error.status = response.status;
    throw error;
  }
  return data;
}
