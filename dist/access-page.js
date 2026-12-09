const form = document.querySelector('#redeem');
const status = document.querySelector('#access-status');
const input = document.querySelector('#access-code');

async function send(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed. Try again.');
  return result;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = '';
  input.removeAttribute('aria-invalid');
  try {
    await send('/api/access/redeem', { code: input.value });
    window.location.assign('/?walkthrough=1');
  } catch (error) {
    status.textContent = error.message;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    button.disabled = false;
  }
});
