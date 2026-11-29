// 512x512 Procedural PBR Albedo + Sobel Normal Map Generator (Zero External Assets)

function makeCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function uploadTex(gl, source, isNormal = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) {
    const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
    gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
  }
  return tex;
}

// Compute a crisp tileable Tangent-Space Normal Map from an albedo/height canvas using Sobel kernel
function buildNormalFromCanvas(gl, srcCanvas, strength = 2.6) {
  const sz = srcCanvas.width;
  const srcCtx = srcCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, sz, sz).data;
  const h = new Float32Array(sz * sz);
  for (let i = 0; i < sz * sz; i++) {
    h[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
  }

  const outCanvas = makeCanvas(sz);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(sz, sz);
  const dst = outImg.data;
  const sample = (x, y) => h[((y + sz) % sz) * sz + ((x + sz) % sz)];

  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y),                           r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - tl - 2 * l - bl) * strength;
      const dy = (bl + 2 * b + br - tl - 2 * t - tr) * strength;
      let nx = -dx, ny = -dy, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const idx = (y * sz + x) * 4;
      dst[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return uploadTex(gl, outCanvas, true);
}

function makeMaterialPair(gl, canvas, normalStrength = 2.4) {
  return {
    albedo: uploadTex(gl, canvas, false),
    normal: buildNormalFromCanvas(gl, canvas, normalStrength)
  };
}

export function buildTextures(gl) {
  const mats = {};

  // 1. Lorencia Lush Dark-Fantasy Meadow Grass (soil variation + layered blades + pebbles)
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#2e3c20'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 180; i++) {
      const x = hash2(i, 1) * 512, y = hash2(i, 2) * 512, r = 18 + hash2(i, 3) * 44;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const warm = hash2(i, 4) > 0.65;
      g.addColorStop(0, warm ? 'rgba(92,84,48,0.28)' : 'rgba(54,84,36,0.32)');
      g.addColorStop(1, 'rgba(46,60,32,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 9500; i++) {
      const x = hash2(i, 5) * 512, y = hash2(i, 6) * 512;
      const v = 54 + Math.floor(hash2(i, 7) * 56);
      ctx.fillStyle = `rgb(${Math.floor(v * 0.68)},${v},${Math.floor(v * 0.36)})`;
      ctx.fillRect(x, y, 2, 7);
    }
    mats.grass = makeMaterialPair(gl, c, 2.2);
  }

  // 2. Noria Enchanted Emerald Moss & Bioluminescent Spores
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#143829'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8500; i++) {
      const x = hash2(i, 11) * 512, y = hash2(i, 12) * 512;
      const v = 42 + Math.floor(hash2(i, 13) * 68);
      ctx.fillStyle = `rgb(${Math.floor(v * 0.30)},${v + 30},${Math.floor(v * 0.64)})`;
      ctx.fillRect(x, y, 3, 6);
    }
    for (let i = 0; i < 160; i++) {
      const x = hash2(i, 15) * 512, y = hash2(i, 16) * 512, r = 3 + hash2(i, 17) * 7;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
      g.addColorStop(0, 'rgba(130,255,195,0.75)');
      g.addColorStop(1, 'rgba(40,180,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    mats.moss = makeMaterialPair(gl, c, 2.0);
  }

  // 3. Devias Sculpted Arctic Snow
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#c4d8ea'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i++) {
      const x = hash2(i, 20) * 512, y = hash2(i, 21) * 512, r = 24 + hash2(i, 22) * 65;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(242,249,255,0.45)');
      g.addColorStop(1, 'rgba(162,190,218,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 3200; i++) {
      const x = hash2(i, 23) * 512, y = hash2(i, 24) * 512;
      ctx.fillStyle = hash2(i, 25) > 0.5 ? 'rgba(255,255,255,0.65)' : 'rgba(145,178,210,0.45)';
      ctx.fillRect(x, y, 3, 2);
    }
    mats.snow = makeMaterialPair(gl, c, 1.5);
  }

  // 4. Lorencia Hand-Laid Medieval Cobblestone (beveled rounded stones + dark mortar + subtle moss!)
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1815'; ctx.fillRect(0, 0, 512, 512);
    const rows = 10, cols = 6;
    const rh = 512 / rows, cw = 512 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + off + 3;
        const y = r * rh + 3;
        const w = cw - 6, h = rh - 6;
        const shade = 78 + Math.floor(hash2(col * 17 + r, r * 31) * 44);
        const warm = Math.floor(hash2(r, col) * 14);
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, `rgb(${shade + warm + 18},${shade + warm + 10},${shade + 2})`);
        grad.addColorStop(0.5, `rgb(${shade + warm},${shade + warm - 4},${shade - 10})`);
        grad.addColorStop(1, `rgb(${shade - 18},${shade - 20},${shade - 24})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,244,218,0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    // Subtle organic weathering & moss in crevices
    for (let i = 0; i < 650; i++) {
      const x = hash2(i, 31) * 512, y = hash2(i, 32) * 512;
      ctx.fillStyle = hash2(i, 33) > 0.72 ? 'rgba(54,78,38,0.22)' : 'rgba(20,16,12,0.16)';
      ctx.fillRect(x, y, 5, 5);
    }
    mats.cobble = makeMaterialPair(gl, c, 3.8);
  }

  // 5. Gothic Castle Ashlar Masonry Wall (chiseled bevels & weathering)
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#191716'; ctx.fillRect(0, 0, 512, 512);
    const rows = 8, cols = 4;
    const rh = 512 / rows, cw = 512 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + off + 3, y = r * rh + 3, w = cw - 6, h = rh - 6;
        const s = 82 + Math.floor(hash2(col + 7, r * 19) * 38);
        const g = ctx.createLinearGradient(x, y, x + w * 0.2, y + h);
        g.addColorStop(0, `rgb(${s + 16},${s + 10},${s + 2})`);
        g.addColorStop(1, `rgb(${s - 18},${s - 20},${s - 24})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(240,226,198,0.16)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
    mats.wall = makeMaterialPair(gl, c, 3.6);
  }

  // 6. Obsidian Dark Stone (Blood Castle / Kalima / Towers)
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#0e0f14'; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 64;
      for (let col = -1; col <= 4; col++) {
        const x = col * 128 + off + 3, y = r * 64 + 3;
        const s = 44 + Math.floor(hash2(col * 9, r * 17) * 32);
        const g = ctx.createLinearGradient(x, y, x, y + 58);
        g.addColorStop(0, `rgb(${s + 14},${s + 14},${s + 24})`);
        g.addColorStop(1, `rgb(${s - 12},${s - 12},${s - 8})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 122, 58);
        ctx.strokeStyle = 'rgba(170,185,220,0.12)';
        ctx.strokeRect(x + 2, y + 2, 118, 54);
      }
    }
    mats.darkstone = makeMaterialPair(gl, c, 3.5);
  }

  // 7. Molten Volcanic Magma / Lava (Blood Castle Chasm!)
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b0503'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 120; i++) {
      const x = hash2(i, 41) * 512, y = hash2(i, 42) * 512, rad = 20 + hash2(i, 43) * 55;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(255,240,120,1)');
      g.addColorStop(0.32, 'rgba(255,105,18,0.88)');
      g.addColorStop(0.7, 'rgba(130,18,6,0.45)');
      g.addColorStop(1, 'rgba(24,4,3,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    // Dark cooled basalt crust islands
    for (let i = 0; i < 70; i++) {
      const x = hash2(i, 45) * 512, y = hash2(i, 46) * 512, r = 12 + hash2(i, 47) * 28;
      ctx.fillStyle = 'rgba(22,12,12,0.72)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    mats.lava = makeMaterialPair(gl, c, 3.2);
  }

  // 8. Kalima Arcane Summoning Rune Stone
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#140f24'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(160,105,255,0.45)'; ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 488, 488);
    ctx.beginPath(); ctx.arc(256, 256, 200, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(245,192,72,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(256, 256, 140, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(256, 256, 72, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 72, 256 + Math.sin(a) * 72);
      ctx.lineTo(256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200);
      ctx.stroke();
    }
    mats.rune = makeMaterialPair(gl, c, 2.8);
  }

  // 9. Glacier Ice & Arcane Water Crystal
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, '#4ba8de'); g.addColorStop(0.5, '#8ee0fa'); g.addColorStop(1, '#3b8fc9');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.52)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 55; i++) {
      const x1 = hash2(i, 51) * 512, y1 = hash2(i, 52) * 512;
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (hash2(i, 53) - 0.5) * 160, y1 + (hash2(i, 54) - 0.5) * 160);
      ctx.stroke();
    }
    mats.ice = makeMaterialPair(gl, c, 2.2);
  }

  // 10. Medieval Oak Timber Planks
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#3c2515'; ctx.fillRect(0, 0, 512, 512);
    for (let p = 0; p < 8; p++) {
      const y = p * 64;
      const shade = 68 + Math.floor(hash2(p, 61) * 26);
      const g = ctx.createLinearGradient(0, y, 0, y + 62);
      g.addColorStop(0, `rgb(${shade + 28},${shade + 4},${Math.floor(shade * 0.54)})`);
      g.addColorStop(1, `rgb(${shade + 10},${shade - 10},${Math.floor(shade * 0.42)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, y + 2, 512, 60);
      for (let s = 0; s < 14; s++) {
        ctx.fillStyle = 'rgba(28,14,6,0.16)';
        ctx.fillRect(0, y + 4 + s * 4, 512, 1.5);
      }
    }
    mats.wood = makeMaterialPair(gl, c, 2.8);
  }

  // 11. Medieval Terracotta/Slate Roof Shingles
  {
    const c = makeCanvas(512); const ctx = c.getContext('2d');
    ctx.fillStyle = '#261412'; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 12; r++) {
      const off = (r % 2) * 24;
      const y = r * 43;
      for (let col = -1; col <= 11; col++) {
        const x = col * 48 + off;
        const v = 90 + Math.floor(hash2(col * 7, r * 13) * 34);
        ctx.fillStyle = `rgb(${v + 36},${Math.floor(v * 0.48)},${Math.floor(v * 0.36)})`;
        ctx.beginPath(); ctx.roundRect(x + 2, y + 2, 44, 40, [4, 4, 14, 14]); ctx.fill();
      }
    }
    mats.roof = makeMaterialPair(gl, c, 3.4);
  }

  // 12. Hammered Forged Fantasy Steel (for Armor, Weapons & Creatures tinted by uColor!)
  {
    const c = makeCanvas(256); const ctx = c.getContext('2d');
    ctx.fillStyle = '#e4e7ec'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const v = 205 + Math.floor(hash2(i, 71) * 48);
      ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 4)})`;
      ctx.fillRect(hash2(i, 72) * 256, hash2(i, 73) * 256, 18, 2);
    }
    mats.metal = makeMaterialPair(gl, c, 1.4);
  }

  return mats;
}
