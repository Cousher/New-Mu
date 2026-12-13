// Optional Non-Blocking Discord Webhook Announcer (Fase 3)
// Reads process.env.DISCORD_WEBHOOK_URL; silent no-op if unset. Never blocks gameplay or crashes the server.

const COLOR_MAP = {
  gold: 0xfacc15,
  purple: 0xa855f7,
  emerald: 0x4ade80,
  crimson: 0xef4444,
  cyan: 0x38bdf8,
  amber: 0xf59e0b
};

export function isDiscordWebhookEnabled(env = process.env) {
  const url = String(env?.DISCORD_WEBHOOK_URL || '').trim();
  return /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(url);
}

export function notifyDiscord(eventType, { title = '', description = '', color = 'gold' } = {}, { fetchImpl = globalThis.fetch, env = process.env } = {}) {
  const url = String(env?.DISCORD_WEBHOOK_URL || '').trim();
  if (!url || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(url)) {
    return Promise.resolve({ sent: false, skipped: true });
  }
  if (typeof fetchImpl !== 'function') {
    return Promise.resolve({ sent: false, skipped: true });
  }

  const embedColor = typeof color === 'number' ? color : (COLOR_MAP[color] || COLOR_MAP.gold);
  const payload = {
    username: 'MU: Crónicas de Lorencia',
    embeds: [{
      title: String(title || eventType || 'Evento del Reino').slice(0, 200),
      description: String(description || '').slice(0, 1500),
      color: embedColor,
      footer: { text: `MU: Crónicas de Lorencia (Season 6) • ${eventType}` },
      timestamp: new Date().toISOString()
    }]
  };

  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), 4000) : null;
  timer?.unref?.();

  return Promise.resolve()
    .then(() => fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      ...(ac ? { signal: ac.signal } : {})
    }))
    .then(res => ({ sent: !!res?.ok, status: res?.status || 0 }))
    .catch(() => ({ sent: false, error: true }))
    .finally(() => { if (timer) clearTimeout(timer); });
}
