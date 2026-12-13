// Handcrafted Multi-Tone Dark-Fantasy SVG Icons for MU Season 6 × World of Warcraft UI

const PATHS = {
  sword:
    '<path d="M19.5 3L12.8 9.7l-2.6-.7-1.7 1.7 2.4 2.4-6.4 6.4 1.6 1.6 6.4-6.4 2.4 2.4 1.7-1.7-.7-2.6L21 4.5V3h-1.5z"/>' +
    '<path d="M19.5 3L11.8 10.7" stroke="#fff" stroke-opacity="0.55" stroke-width="1.1" fill="none" stroke-linecap="round"/>',
  whirl:
    '<path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5h-2.8a6.7 6.7 0 1 1-6.7-6.7V2.5zm0 4.2a5.3 5.3 0 1 0 5.3 5.3h-2.4a2.9 2.9 0 1 1-2.9-2.9V6.7z"/>' +
    '<circle cx="12" cy="12" r="1.8" fill="#fff" fill-opacity="0.75"/>',
  pierce:
    '<path d="M4 20L19 5m0 0h-6.5m6.5 0v6.5" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M9 15l7-7" stroke="#fff" stroke-opacity="0.6" stroke-width="1" fill="none" stroke-linecap="round"/>' +
    '<circle cx="19" cy="5" r="2.2" fill="#fff" fill-opacity="0.85"/>',
  slam:
    '<path d="M12 2l2.9 6.6L22 9.4l-5.4 4.5 1.7 7L12 17l-6.3 3.9 1.7-7L2 9.4l7.1-.8L12 2z"/>' +
    '<path d="M12 5.5l1.6 3.8 4 .5-3 2.6.9 4L12 14.3l-3.5 2.1.9-4-3-2.6 4-.5L12 5.5z" fill="#fff" fill-opacity="0.32"/>',
  heart:
    '<path d="M12 21.2s-7.8-4.8-9.7-9.4C.9 8.3 3.4 4.3 7.2 4.3c2.2 0 3.8 1.2 4.8 2.7 1-1.5 2.6-2.7 4.8-2.7 3.8 0 6.3 4 4.9 7.5-1.9 4.6-9.7 9.4-9.7 9.4z"/>' +
    '<path d="M6.8 7.4c-1.5.4-2.4 1.8-2.1 3.3" stroke="#fff" stroke-opacity="0.55" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
  shield:
    '<path d="M12 2L4 5.2v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11v-6L12 2z"/>' +
    '<path d="M12 4.2v15.6c3.3-1.1 5.8-4.5 5.8-8.6V6.6L12 4.2z" fill="#000" fill-opacity="0.22"/>' +
    '<path d="M12 4.6L6.4 6.8v4.4c0 3.7 2.2 6.8 5.6 8" stroke="#fff" stroke-opacity="0.45" stroke-width="1.1" fill="none"/>',
  orb:
    '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/>' +
    '<circle cx="12" cy="12" r="4.8" fill-opacity="0.38"/>' +
    '<circle cx="10.2" cy="10" r="1.8" fill="#fff" fill-opacity="0.72"/>',
  spirits:
    '<path d="M12 2.5C7.6 4.8 4.8 9 5.8 14c1 3.2 3.2 5.4 6.2 7.5 3-2.1 5.2-4.3 6.2-7.5 1-5-1.8-9.2-6.2-11.5z"/>' +
    '<path d="M12 7.5c2.2 2.2 2.2 5.4 0 7.6-2.2-2.2-2.2-5.4 0-7.6z" fill="#fff" fill-opacity="0.55"/>',
  frost:
    '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
    '<polygon points="12,8 15.5,12 12,16 8.5,12" fill="#fff" fill-opacity="0.55"/>',
  meteor:
    '<path d="M19 3l-7.2 7.2-2.8-1-5.5 9.8 9.8-5.5-1-2.8L19.5 3.5 19 3z"/>' +
    '<circle cx="8" cy="16" r="2.8" fill="#fff" fill-opacity="0.65"/>',
  barrier:
    '<circle cx="12" cy="12" r="9.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-dasharray="4 2.2"/>' +
    '<path d="M12 5.5l5.4 3v4.3c0 3.2-2.3 5.5-5.4 6.4-3.1-.9-5.4-3.2-5.4-6.4V8.5l5.4-3z"/>' +
    '<path d="M12 7.5v9.8" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2"/>',
  blink:
    '<path d="M13.5 2L4 14h6.8l-1.3 8L20 10h-6.8l.3-8z"/>' +
    '<path d="M12.5 5.5L7.5 12h4.2l-.6 4.5" stroke="#fff" stroke-opacity="0.6" stroke-width="1.1" fill="none"/>',
  arrow:
    '<path d="M4 20L20 4M20 4h-7.2M20 4v7.2M7.5 16.5L3 18l1.5-4.5" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M9 15l9-9" stroke="#fff" stroke-opacity="0.55" stroke-width="1" fill="none"/>',
  volley:
    '<path d="M3 19L15 7m-4 14L21 11M3 11l8-8" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    '<circle cx="15" cy="7" r="1.5" fill="#fff" fill-opacity="0.75"/><circle cx="21" cy="11" r="1.5" fill="#fff" fill-opacity="0.75"/>',
  heal:
    '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/>' +
    '<path d="M10.8 5.2h2.4v5.6h5.6v2.4h-5.6v5.6h-2.4v-5.6H5.2v-2.4h5.6V5.2z" fill="#fff" fill-opacity="0.32"/>',
  wings:
    '<path d="M1.8 6.5c4.2 0 7.4 2.2 10.2 6.2 2.8-4 6-6.2 10.2-6.2-1.1 5.4-3.3 9.4-7.2 11.4-1.4.7-2.4.9-3 .9s-1.6-.2-3-.9C5.1 15.9 2.9 11.9 1.8 6.5z"/>' +
    '<path d="M4.5 9c2.8.8 5.2 2.5 7.5 5.4 2.3-2.9 4.7-4.6 7.5-5.4" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2" fill="none" stroke-linecap="round"/>',
  slash:
    '<path d="M3.5 18.5C6.8 9 13 4.8 20.5 3.5c-3 6.5-7.4 12.6-17 15z"/>' +
    '<path d="M7 15.8c3.4-5.2 7.2-8.4 11.5-10.3" stroke="#fff" stroke-opacity="0.6" stroke-width="1.2" fill="none" stroke-linecap="round"/>',
  fire:
    '<path d="M12 2c3 4 6.4 6.9 6.4 11.2a6.4 6.4 0 1 1-12.8 0c0-2.9 1.5-5.5 3.2-7.2 0 2 1 3.1 2.1 3.1 0-3.1.5-5.2 1.1-7.1z"/>' +
    '<path d="M12 10.5c1.6 1.8 2.6 3.5 2.6 5.2a2.6 2.6 0 1 1-5.2 0c0-1.7 1-3.4 2.6-5.2z" fill="#fff" fill-opacity="0.55"/>',
  storm:
    '<path d="M13.5 2L4.5 13h6.4l-2 9L19.5 10h-6.4l.4-8z"/>' +
    '<path d="M12.5 5.5L8 11.5h4.2l-1 5" stroke="#fff" stroke-opacity="0.58" stroke-width="1.1" fill="none"/>',
  aura:
    '<circle cx="12" cy="12" r="4.2"/>' +
    '<circle cx="12" cy="12" r="2" fill="#fff" fill-opacity="0.65"/>' +
    '<path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  crown:
    '<path d="M3 18.5h18l-2-10.5-4.5 4.2L12 4.5 9.5 12.2 5 8l-2 10.5z"/>' +
    '<rect x="4" y="19.5" width="16" height="2" rx="1" fill="#fff" fill-opacity="0.45"/>' +
    '<circle cx="12" cy="14" r="1.4" fill="#fff" fill-opacity="0.72"/>',
  fist:
    '<path d="M6 10V7a2 2 0 0 1 4 0v2h1V6a2 2 0 0 1 4 0v3h1V8a2 2 0 0 1 4 0v6a6 6 0 0 1-6 6h-3a6 6 0 0 1-5-6v-4z"/>' +
    '<path d="M8.5 13.5h7" stroke="#fff" stroke-opacity="0.4" stroke-width="1.4" stroke-linecap="round"/>',
  helm:
    '<path d="M4.8 13.2a7.2 7.2 0 0 1 14.4 0v6.3h-4.2v-4.2H9v4.2H4.8v-6.3z"/>' +
    '<path d="M12 6v5.2" stroke="#fff" stroke-opacity="0.52" stroke-width="1.4" stroke-linecap="round"/>',
  armor:
    '<path d="M6 4l6 3 6-3 3.2 4.2-3.2 3v9.3H6v-9.3L2.8 8.2 6 4z"/>' +
    '<path d="M12 7v11.5M8.5 10.5h7" stroke="#fff" stroke-opacity="0.38" stroke-width="1.3" stroke-linecap="round"/>',
  pants:
    '<path d="M6 3.5h12l1.4 17H14l-2-9.2-2 9.2H4.6l1.4-17z"/>' +
    '<path d="M7.2 6.8h9.6" stroke="#fff" stroke-opacity="0.42" stroke-width="1.4" stroke-linecap="round"/>',
  gloves:
    '<path d="M7 11V5h2v5h1V4h2v6h1V5h2v6h1V8h2v7a5 5 0 0 1-5 5H9a4 4 0 0 1-2-7z"/>' +
    '<path d="M8.5 16.5h7" stroke="#fff" stroke-opacity="0.35" stroke-width="1.3" stroke-linecap="round"/>',
  boots:
    '<path d="M7 3.8h6v10.2l5.2 2v4.2H5.8V3.8H7z"/>' +
    '<path d="M7.5 17.5h9" stroke="#fff" stroke-opacity="0.38" stroke-width="1.2" stroke-linecap="round"/>',
  ring:
    '<circle cx="12" cy="13.5" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/>' +
    '<polygon points="12,3 15.2,6 12,9.2 8.8,6"/>' +
    '<polygon points="12,4.2 13.8,6 12,7.6 10.2,6" fill="#fff" fill-opacity="0.6"/>',
  trinket:
    '<path d="M7 3.5C8.5 7 10 8.5 12 8.5S15.5 7 17 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
    '<polygon points="12,8.5 17.2,14.2 12,21 6.8,14.2"/>' +
    '<polygon points="12,10.8 14.8,14.2 12,18 9.2,14.2" fill="#fff" fill-opacity="0.55"/>',
  pet:
    '<path d="M5 17.5c0-4 2.5-6.8 7-6.8s7 2.8 7 6.8c0 1.8-1.5 3-3.5 3h-7c-2 0-3.5-1.2-3.5-3z"/>' +
    '<circle cx="6.2" cy="8.2" r="2.1"/><circle cx="10.2" cy="5.6" r="2.1"/><circle cx="14.2" cy="5.6" r="2.1"/><circle cx="18.2" cy="8.2" r="2.1"/>',
  skull:
    '<path d="M12 2.8a8 8 0 0 0-8 8c0 3 1.6 5.2 3.5 6.4V20.5h9v-3.3c1.9-1.2 3.5-3.4 3.5-6.4a8 8 0 0 0-8-8zm-3 9.2a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm6 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/>',
  bag:
    '<path d="M7 7V5a5 5 0 0 1 10 0v2h3v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7h3zm2 0h6V5a3 3 0 0 0-6 0v2z"/>' +
    '<rect x="9.5" y="11" width="5" height="3" rx="1" fill="#fff" fill-opacity="0.45"/>',
  scroll:
    '<path d="M6 3h11a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z"/>' +
    '<path d="M7.5 8h9M7.5 12h9M7.5 16h5.5" stroke="#0c0e14" stroke-width="1.8" stroke-linecap="round"/>',
  anvil:
    '<path d="M2.8 8h18.4v3c0 2.1-2.1 3.2-5.2 3.2h-1l2.2 5.3H6.8L9 14.2H8c-3.1 0-5.2-1.1-5.2-3.2V8z"/>' +
    '<path d="M5 9.8h14" stroke="#fff" stroke-opacity="0.42" stroke-width="1.2" stroke-linecap="round"/>',
  coins:
    '<ellipse cx="12" cy="7" rx="7" ry="3"/>' +
    '<path d="M5 7v4c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 11v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<ellipse cx="10.5" cy="6.6" rx="2.8" ry="1" fill="#fff" fill-opacity="0.45"/>',
  map:
    '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zm6-2v14m6-12v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  gem:
    '<polygon points="12,2 19.5,8.2 12,22 4.5,8.2"/>' +
    '<polygon points="12,2 19.5,8.2 12,9.8" fill="#fff" fill-opacity="0.45"/>' +
    '<polygon points="12,9.8 19.5,8.2 12,22" fill="#000" fill-opacity="0.22"/>',
  box:
    '<path d="M3.5 9L12 3.8 20.5 9v9.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V9z"/>' +
    '<path d="M3.5 9l8.5 3.6L20.5 9M12 12.6v7.9" stroke="#1a1204" stroke-width="1.6" fill="none"/>' +
    '<polygon points="12,11.2 14.2,13.5 12,15.8 9.8,13.5" fill="#fff8cc"/>',
  staff:
    '<path d="M5 19.5L15.8 8.7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>' +
    '<circle cx="17.5" cy="6.5" r="3.2"/>' +
    '<circle cx="16.6" cy="5.7" r="1.2" fill="#fff" fill-opacity="0.72"/>' +
    '<path d="M17.5 1.5v1.6M22.5 6.5h-1.6M17.5 11.5V9.9M12.5 6.5h1.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  bow:
    '<path d="M6 19C5 12 12 5 19 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M6 19L19 6M8 16l9-9m0 0h-4.5m4.5 0v4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  sparkle:
    '<path d="M12 2l2.1 6.4L20.5 10l-6.4 2.1L12 18.5l-2.1-6.4L3.5 10l6.4-2.1L12 2zm6.5 13l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5z"/>' +
    '<circle cx="12" cy="10" r="1.6" fill="#fff" fill-opacity="0.75"/>',
  cube:
    '<polygon points="12,2.5 20.5,7.2 12,12 3.5,7.2"/>' +
    '<polygon points="3.5,7.2 12,12 12,21.5 3.5,16.8" fill-opacity="0.72"/>' +
    '<polygon points="20.5,7.2 12,12 12,21.5 20.5,16.8" fill-opacity="0.48"/>' +
    '<path d="M12 2.5L20.5 7.2v9.6L12 21.5 3.5 16.8V7.2L12 2.5zm0 9.5v9.5M3.5 7.2L12 12l8.5-4.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>'
};

export function svgIcon(name, size = 20, color = 'currentColor') {
  const path = PATHS[name] || PATHS.orb;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" style="color:${color};display:inline-block;vertical-align:middle;flex-shrink:0;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.65))">${path}</svg>`;
}
