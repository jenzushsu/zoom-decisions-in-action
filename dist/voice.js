// A future Zoom Voice Agent source can implement the same listen callbacks.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export const voiceInput = {
  available: Boolean(Recognition),
  listen({ onTranscript, onError, onEnd }) {
    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.onresult = event => onTranscript(event.results[0][0].transcript);
    recognition.onerror = event => onError(event.error);
    recognition.onend = onEnd;
    recognition.start();
    return () => recognition.abort();
  }
};
