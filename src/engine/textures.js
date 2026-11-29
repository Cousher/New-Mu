// Procedural WebGL2 Texture Atlas Generator (zero external image files needed)

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createTextureFromCanvas(gl, canvas) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

export function buildTextures(gl) {
  const textures = {};

  // 1. Lorencia Grass
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#3c4c28'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3600; i++) {
      const x = hash2(i, 1) * 256, y = hash2(i, 2) * 256;
      const g = 58 + Math.floor(hash2(i, 3) * 42);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.40)})`;
      ctx.fillRect(x, y, 2, 5);
    }
    for (let i = 0; i < 420; i++) {
      const x = hash2(i, 9) * 256, y = hash2(i, 10) * 256;
      ctx.fillStyle = 'rgba(128,112,72,0.22)';
      ctx.fillRect(x, y, 6, 4);
    }
    textures.grass = createTextureFromCanvas(gl, c);
  }

  // 2. Noria Moss
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b4735'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const x = hash2(i, 4) * 256, y = hash2(i, 5) * 256;
      const v = 50 + Math.floor(hash2(i, 6) * 60);
      ctx.fillStyle = `rgb(${Math.floor(v * 0.35)},${v + 24},${Math.floor(v * 0.65)})`;
      ctx.fillRect(x, y, 3, 4);
    }
    for (let i = 0; i < 90; i++) {
      const x = hash2(i, 14) * 256, y = hash2(i, 15) * 256;
      ctx.fillStyle = 'rgba(110,255,180,0.45)';
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    textures.moss = createTextureFromCanvas(gl, c);
  }

  // 3. Devias Snow
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#c9d9e8'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = hash2(i, 7) * 256, y = hash2(i, 8) * 256;
      const b = 185 + Math.floor(hash2(i, 11) * 65);
      ctx.fillStyle = `rgb(${b - 14},${b - 4},${Math.min(255, b + 8)})`;
      ctx.fillRect(x, y, 5, 3);
    }
    textures.snow = createTextureFromCanvas(gl, c);
  }

  // 4. Medieval Cobblestone (Lorencia Plaza)
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#2d2925'; ctx.fillRect(0, 0, 256, 256);
    const rows = 8, cols = 4;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + offset;
        const y = r * rh;
        const shade = 82 + Math.floor(hash2(col + r * 11, r) * 34);
        ctx.fillStyle = `rgb(${shade + 8},${shade + 2},${shade - 6})`;
        ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        ctx.strokeStyle = 'rgba(220,205,180,0.16)';
        ctx.strokeRect(x + 3, y + 3, cw - 6, rh - 6);
      }
    }
    textures.cobble = createTextureFromCanvas(gl, c);
  }

  // 5. Dark Stone (Blood Castle / Kalima / Castle Walls)
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#18181f'; ctx.fillRect(0, 0, 256, 256);
    const rows = 8, cols = 4;
    const rh = 32, cw = 64;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 32;
      for (let col = -1; col <= cols; col++) {
        const shade = 40 + Math.floor(hash2(col * 7, r * 13) * 28);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 8})`;
        ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    textures.darkstone = createTextureFromCanvas(gl, c);
  }

  // 6. Molten Lava (Blood Castle chasm)
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#260806'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 65; i++) {
      const x = hash2(i, 21) * 256, y = hash2(i, 22) * 256, rad = 14 + hash2(i, 23) * 26;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(255,210,70,0.95)');
      g.addColorStop(0.4, 'rgba(255,80,20,0.75)');
      g.addColorStop(1, 'rgba(40,6,4,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    textures.lava = createTextureFromCanvas(gl, c);
  }

  // 7. Kalima Rune Floor
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#191229'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(130,90,210,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.beginPath(); ctx.arc(128, 128, 92, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(218,165,64,0.38)';
    ctx.beginPath(); ctx.arc(128, 128, 60, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60);
      ctx.lineTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
      ctx.stroke();
    }
    textures.rune = createTextureFromCanvas(gl, c);
  }

  // 8. Ice / Crystal
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#5db9e8'); g.addColorStop(0.5, '#92dcf7'); g.addColorStop(1, '#4ca3d9');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const x1 = hash2(i, 31) * 256, y1 = hash2(i, 32) * 256;
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (hash2(i, 33) - 0.5) * 90, y1 + (hash2(i, 34) - 0.5) * 90);
      ctx.stroke();
    }
    textures.ice = createTextureFromCanvas(gl, c);
  }

  // 9. Castle Masonry Wall
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#36322d'; ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 32;
      for (let col = -1; col <= 4; col++) {
        const s = 74 + Math.floor(hash2(col + 3, r + 5) * 32);
        ctx.fillStyle = `rgb(${s + 6},${s + 2},${s - 4})`;
        ctx.fillRect(col * 64 + off + 2, r * 32 + 2, 60, 28);
      }
    }
    textures.wall = createTextureFromCanvas(gl, c);
  }

  // 10. Timber Wood
  {
    const c = makeCanvas(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#4a311e'; ctx.fillRect(0, 0, 256, 256);
    for (let p = 0; p < 8; p++) {
      const y = p * 32;
      const shade = 65 + Math.floor(hash2(p, 41) * 24);
      ctx.fillStyle = `rgb(${shade + 22},${shade},${Math.floor(shade * 0.55)})`;
      ctx.fillRect(0, y + 1, 256, 30);
    }
    textures.wood = createTextureFromCanvas(gl, c);
  }

  // 11. Brushed White/Neutral (tinted via shader uColor for mobs, armor, weapons, spells)
  {
    const c = makeCanvas(64); const ctx = c.getContext('2d');
    ctx.fillStyle = '#e6e6e6'; ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 240; i++) {
      const v = 215 + Math.floor(hash2(i, 51) * 40);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(hash2(i, 52) * 64, hash2(i, 53) * 64, 6, 2);
    }
    textures.metal = createTextureFromCanvas(gl, c);
  }

  return textures;
}
