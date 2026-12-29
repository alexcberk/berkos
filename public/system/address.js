export function webAddress(text) {
  if (!text || /[\\\u0000-\u001f]/.test(text)) return;
  const explicit = /^https?:\/\//i.test(text);
  const rest = text.replace(/^(?:https?:)?\/\//i, '');
  const host = rest.split(/[/?#]/, 1)[0];
  if (!host || /[\s@]/.test(host)) return;
  // URL interprets bare numbers (including years) as IPv4 addresses.
  if (!explicit && !host.includes('.') && !host.startsWith('[') && !/^localhost(:\d+)?$/i.test(host)) return;
  let url;
  try { url = new URL(explicit ? text : 'https://' + rest); } catch { return; }
  if (url.hostname.startsWith('.') || url.hostname.includes('..')) return;
  if (!explicit && /^[\d.]+$/.test(url.hostname) && !host.startsWith(url.hostname)) return;
  return url;
}
