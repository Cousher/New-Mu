// Crisp Handcrafted SVG Icons for MU Season 6 x WoW UI (zero external icon dependencies)

const PATHS = {
  sword:    '<path d="M19 3l-6 6-4-1-2 2 3 3-6 6 2 2 6-6 3 3 2-2-1-4 6-6V3z"/>',
  whirl:    '<path d="M12 3a9 9 0 1 0 9 9h-3a6 6 0 1 1-6-6V3zm0 4a5 5 0 1 0 5 5h-2a3 3 0 1 1-3-3V7z"/>',
  pierce:   '<path d="M4 20L19 5m0 0h-6m6 0v6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="19" cy="5" r="2"/>',
  slam:     '<path d="M12 2l3 7h7l-5.5 4.2L18.5 21 12 16.5 5.5 21l2-7.8L2 9h7z"/>',
  heart:    '<path d="M12 21s-7.5-4.7-9.5-9.2C1 8.4 3.4 4.5 7.2 4.5c2.1 0 3.7 1.1 4.8 2.6 1.1-1.5 2.7-2.6 4.8-2.6 3.8 0 6.2 3.9 4.7 7.3C19.5 16.3 12 21 12 21z"/>',
  shield:   '<path d="M12 2L4 5v6c0 5.3 3.4 9.7 8 11 4.6-1.3 8-5.7 8-11V5l-8-3z"/>',
  orb:      '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3.5"/>',
  spirits:  '<path d="M12 3c-4 2-7 6-6 11 1 3 3 5 6 7 3-2 5-4 6-7 1-5-2-9-6-11zm0 5c2 2 2 5 0 7-2-2-2-5 0-7z"/>',
  frost:    '<path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  meteor:   '<path d="M18 3l-7 7-3-1-5 9 9-5-1-3 7-7z"/><circle cx="8" cy="16" r="2.5"/>',
  barrier:  '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="4 2"/><path d="M12 6l5 3v4c0 3-2.2 5.2-5 6-2.8-.8-5-3-5-6V9l5-3z"/>',
  blink:    '<path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/>',
  arrow:    '<path d="M4 20L20 4M20 4h-7M20 4v7M7 17l-4 1 1-4" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  volley:   '<path d="M3 19L15 7m-4 14L21 11M3 11l8-8" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  heal:     '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/>',
  wings:    '<path d="M2 7c4 0 7 2 10 6 3-4 6-6 10-6-1 5-3 9-7 11-1.4.7-2.4.8-3 .8s-1.6-.1-3-.8C5 16 3 12 2 7z"/>',
  slash:    '<path d="M4 18C7 9 13 5 20 4c-3 6-7 12-16 14z"/>',
  fire:     '<path d="M12 2c2.8 4 6 6.8 6 11a6 6 0 1 1-12 0c0-2.8 1.5-5.3 3-7 0 2 1 3 2 3 0-3 .5-5 1-7z"/>',
  storm:    '<path d="M13 2L5 13h6l-2 9 10-12h-6l0-8z"/>',
  aura:     '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  crown:    '<path d="M3 18h18l-2-10-4.5 4L12 5l-2.5 7L5 8l-2 10z"/>',
  fist:     '<path d="M6 10V7a2 2 0 0 1 4 0v2h1V6a2 2 0 0 1 4 0v3h1V8a2 2 0 0 1 4 0v6a6 6 0 0 1-6 6h-3a6 6 0 0 1-5-6v-4z"/>',
  helm:     '<path d="M5 13a7 7 0 0 1 14 0v6h-4v-4h-6v4H5v-6z"/>',
  armor:    '<path d="M6 4l6 3 6-3 3 4-3 3v9H6v-9L3 8l3-4z"/>',
  gloves:   '<path d="M7 11V5h2v5h1V4h2v6h1V5h2v6h1V8h2v7a5 5 0 0 1-5 5H9a4 4 0 0 1-2-7z"/>',
  boots:    '<path d="M7 4h6v10l5 2v4H6V4z"/>',
  ring:     '<circle cx="12" cy="13" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M9 5l3-2 3 2-3 3-3-3z"/>',
  skull:    '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.6 5.2 3.5 6.4V20h9v-2.6c1.9-1.2 3.5-3.4 3.5-6.4a8 8 0 0 0-8-8zm-3 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>',
  bag:      '<path d="M7 7V5a5 5 0 0 1 10 0v2h3v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7h3zm2 0h6V5a3 3 0 0 0-6 0v2z"/>',
  scroll:   '<path d="M6 3h11a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm2 5h8v2H8V8zm0 4h8v2H8v-2zm0 4h5v2H8v-2z"/>',
  anvil:    '<path d="M3 8h18v3c0 2-2 3-5 3h-1l2 5H7l2-5H8c-3 0-5-1-5-3V8z"/>',
  coins:    '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v4c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 11v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4" fill="none" stroke="currentColor" stroke-width="2"/>',
  map:      '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zm6-2v14m6-12v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  gem:      '<path d="M12 2l7 6-7 14L5 8l7-6z"/>',
  box:      '<path d="M4 9l8-5 8 5v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9zm8-5v6m-8-1l8 3 8-3"/><circle cx="12" cy="13" r="1.7" fill="#0d1018"/>',
  staff:    '<path d="M5 19L16 8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="17.5" cy="6.5" r="3"/><path d="M17.5 1.8v1.6M22.2 6.5h-1.6M17.5 11.2V9.6M12.8 6.5h1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  bow:      '<path d="M6 19C5 12 12 5 19 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M6 19L19 6M8 16l9-9m0 0h-4.5m4.5 0v4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  sparkle:  '<path d="M12 2l2.1 6.4L20.5 10l-6.4 2.1L12 18.5l-2.1-6.4L3.5 10l6.4-2.1L12 2zm6.5 13l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5z"/>'
};

export function svgIcon(name, size = 20, color = 'currentColor') {
  const path = PATHS[name] || PATHS.orb;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" style="color:${color};display:inline-block;vertical-align:middle;flex-shrink:0">${path}</svg>`;
}
