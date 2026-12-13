// Isomorphic XSS Prevention & Chat Anti-Spam Utilities (Shared across Client UI & Authoritative Server)

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

const HTML_ESCAPE_RE = /[&<>"'`]/g;

/**
 * Escapes any user-controlled string before interpolating into HTML or attributes.
 */
export function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(HTML_ESCAPE_RE, ch => HTML_ESCAPE_MAP[ch] || ch);
}

const LOOKALIKES = { '<': '‹', '>': '›', '"': '″', "'": '’', '`': 'ˋ' };

/**
 * Strips raw control chars for plain chat messages.
 */
export function sanitizePlainText(val, maxLen = 72) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Defense-in-depth server sanitization for stored/broadcast player identifiers (names, LFG notes, guild names):
 * drops control chars and replaces characters that can open HTML tags or break attributes with harmless look-alikes.
 */
export function cleanPlayerText(val, maxLen = 64) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>"'`]/g, ch => LOOKALIKES[ch])
    .trim()
    .slice(0, maxLen);
}

/**
 * NDui-inspired Chat Anti-Spam Guard:
 * - Blocks empty messages
 * - Blocks duplicate messages sent within `dupWindowMs` (default 4.5s)
 * - Blocks rapid burst flooding (>4 messages inside 3.5s)
 * - Normalizes excessive ALL-CAPS shouting (>14 chars and >80% uppercase)
 */
export function evaluateChatSpam(tracker, rawText, nowMs = Date.now(), { dupWindowMs = 4500 } = {}) {
  const clean = sanitizePlainText(rawText, 180);
  if (!clean) return { ok: false, reason: 'empty', text: '' };

  if (!tracker.recent) tracker.recent = [];
  tracker.recent = tracker.recent.filter(ts => nowMs - ts < 3500);
  if (tracker.recent.length >= 4) {
    return { ok: false, reason: 'flood', msg: '⏳ [Anti-Spam] Estás enviando mensajes demasiado rápido. Espera un par de segundos.' };
  }

  const normKey = clean.toLowerCase();
  if (tracker.lastKey === normKey && tracker.lastAt && (nowMs - tracker.lastAt) < dupWindowMs) {
    return { ok: false, reason: 'duplicate', msg: '⏳ [Anti-Spam] Evita repetir el mismo mensaje consecutivamente.' };
  }

  let finalTxt = clean;
  const letters = clean.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '');
  if (letters.length >= 14) {
    const uppers = letters.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length;
    if (uppers / letters.length > 0.82) {
      finalTxt = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
    }
  }

  tracker.lastKey = normKey;
  tracker.lastAt = nowMs;
  tracker.recent.push(nowMs);
  return { ok: true, text: finalTxt };
}
