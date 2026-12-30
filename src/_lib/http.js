// Reads a request body as text, or returns null once it exceeds maxBytes.
// Content-Length can be missing or wrong, so the bytes are counted as they arrive.
export async function readTextLimited(request, maxBytes) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) return null;
  if (!request.body) return '';

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}
