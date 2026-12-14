#!/usr/bin/env python3
"""
Dragon III — Ceniza Viva (Set Armor Generator for New Mu)
Adapted from Dragon-III-Ceniza-Viva-fuentes (forge.py) with:
  - Direct skeleton extraction from assets/models/mu/sets/set_dragon.glb (60 joints, zero duplicate rig.glb)
  - 4-channel RGBA Oxides (ORM + signed relief alpha centered at 128 for gearFinish.js)
  - Full 5-stage +0..+15 volcanic evolution (dark scorched-ash E albedo at +0..+6 Basalto ->
    blazing molten orange Embers at +10..+15, plus recessed helm eyes & armor fissures across all 5 slots)
  - Web-MMORPG payload optimization (1024x512 JPEG albedo, 512x256 lossless Normal/ORM, UINT8 JOINTS_0)
Output: assets/models/mu/sets/set_ceniza_viva.glb
"""
import io
import json
import math
import struct
import zlib
from math import cos, pi, sin
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
RIG_PATH = ROOT / 'assets/models/mu/sets/set_dragon.glb'
OUT_PATH = ROOT / 'assets/models/mu/sets/set_ceniza_viva.glb'

A = lambda x: np.array(x, float)


def norm(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-10)


def load_reference_rig(path: Path):
    raw = path.read_bytes()
    j_end = int.from_bytes(raw[12:16], 'little') + 20
    src = json.loads(raw[20:j_end])
    pos = j_end + 8
    ibm_idx = src['skins'][0]['inverseBindMatrices']
    acc = dict(src['accessors'][ibm_idx])
    bv = src['bufferViews'][acc['bufferView']]
    off = pos + bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    ibm = raw[off:off + acc['count'] * 64]
    acc.pop('byteOffset', None)
    mats = np.linalg.inv(np.frombuffer(ibm, dtype='<f4').reshape(-1, 4, 4).transpose((0, 2, 1)))
    skeleton = {k: src[k] for k in ('nodes', 'skins', 'scenes')}
    skeleton['skins'][0]['inverseBindMatrices'] = 0
    return skeleton, acc, ibm, mats


g, ibm_acc, ibm_bytes, M = load_reference_rig(RIG_PATH)
bin_buf = bytearray()
g.update(
    asset={'version': '2.0', 'generator': 'New Mu | Dragon III - Ceniza Viva'},
    scene=0,
    meshes=[],
    accessors=[],
    bufferViews=[],
    materials=[],
    textures=[],
    images=[],
    samplers=[dict(wrapS=33071, wrapT=33071, minFilter=9987, magFilter=9729)],
)


def view(raw: bytes, target=None):
    bin_buf.extend(bytes(-len(bin_buf) % 4))
    item = dict(buffer=0, byteOffset=len(bin_buf), byteLength=len(raw))
    if target:
        item['target'] = target
    g['bufferViews'].append(item)
    bin_buf.extend(raw)
    return len(g['bufferViews']) - 1


ibm_acc['bufferView'] = view(ibm_bytes)
g['accessors'].append(ibm_acc)


def put(arr, comp='f4', index=False, position=False):
    dtype_map = {'u1': ('<u1', 5121), 'u2': ('<u2', 5123), 'f4': ('<f4', 5126)}
    np_dt, gl_dt = dtype_map[comp]
    val = np.array(arr, np_dt)
    assert np.isfinite(val).all()
    v = dict(
        componentType=gl_dt,
        bufferView=view(val.tobytes(), 34963 if index else 34962),
        count=len(val),
        type='SCALAR' if index else 'VEC' + str(val.shape[1]),
    )
    if position:
        v.update(min=val.min(0).tolist(), max=val.max(0).tolist())
    g['accessors'].append(v)
    return len(g['accessors']) - 1


def encode_png(data: np.ndarray) -> bytes:
    def chunk(k, b):
        return struct.pack('>I', len(b)) + k + b + struct.pack('>I', zlib.crc32(k + b))

    h, w, c = data.shape
    a = np.clip(data, 0, 255).astype('u1')
    diff = a.copy()
    diff[:, 1:] -= a[:, :-1]
    stream = b''.join(b'\1' + r.tobytes() for r in diff)
    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6 if c == 4 else 2, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(stream, 9))
        + chunk(b'IEND', b'')
    )


def encode_jpeg_or_png(data: np.ndarray, quality=92):
    arr = np.clip(data, 0, 255).astype('u1')
    try:
        from PIL import Image
        im = Image.fromarray(arr, mode='RGB')
        out = io.BytesIO()
        im.save(out, format='JPEG', quality=quality, optimize=True)
        jpg = out.getvalue()
        if len(jpg) > 100:
            return jpg, 'image/jpeg'
    except Exception:
        pass
    return encode_png(arr), 'image/png'


def downsample_2x(arr: np.ndarray) -> np.ndarray:
    h, w, c = arr.shape
    return arr.reshape(h // 2, 2, w // 2, 2, c).mean(axis=(1, 3))


def tex(data: np.ndarray, name: str, jpeg_quality=None):
    if jpeg_quality is not None and data.shape[2] == 3:
        raw, mime = encode_jpeg_or_png(data, jpeg_quality)
    else:
        raw, mime = encode_png(data), 'image/png'
    g['images'].append(dict(bufferView=view(raw), mimeType=mime, name=name))
    g['textures'].append(dict(source=len(g['images']) - 1, sampler=0))
    return dict(index=len(g['textures']) - 1)


def lacquer():
    rng = np.random.default_rng(47)
    y, x = np.indices((512, 1024))
    t = x // 256 + 4 * (y // 256)
    u = (x % 256) / 255.0
    v = (y % 256) / 255.0

    def noise(k):
        a = gaussian_filter(rng.normal(size=t.shape), k)
        return a / a.std()

    broad = noise(11)
    mid = noise(2)
    grain = noise(0.35)
    salt = noise(0.92)

    # 8 PBR tiles (4x2):
    #   0:R forged iron | 1:D obsidian iron | 2:G antique gold | 3:S crimson brocade
    #   4:B aged bronze | 5:E dark charred volcanic ash (glows ONLY via Embers at +7..+15!)
    #   6:L matte leather | 7:W dark visor iron
    base = A([
        [62, 59, 61],
        [36, 35, 40],
        [146, 101, 61],
        [68, 17, 20],
        [110, 78, 48],
        [44, 20, 14],
        [42, 29, 25],
        [26, 22, 22],
    ])[t]
    border = np.minimum(v, 1 - v)
    edge = np.exp(-((border - 0.048) / 0.013) ** 2)
    line = np.exp(-((border - 0.092) / 0.005) ** 2)
    thread = np.sin(2 * pi * u * 90) * np.cos(2 * pi * v * 83) * (t == 3)
    brocade = np.exp(-((abs((u * 5) % 1 - 0.5) - 0.19 - 0.13 * np.cos(v * 10 * pi)) / 0.03) ** 2) * (t == 3)
    scratch = np.maximum(0, grain * 0.32 + mid * 0.18 + salt * 0.43 - 0.93)
    scar = np.exp(-(np.sin(u * 66 + v * 15 + 0.1 * mid) / 0.1) ** 2) * np.clip(salt + broad - 1, 0, 1)
    patina = np.clip(broad * 0.38 + mid * 0.33 + 0.15 * grain, 0, 1)
    is_nonmetal = (t == 3) | (t == 5) | (t == 6)

    bright = (
        0.95
        + 0.09 * broad
        + 0.07 * mid
        + 0.07 * grain
        + 0.07 * salt
        + 0.46 * edge * (~is_nonmetal)
        - 0.42 * line * (~is_nonmetal)
        + 0.65 * scratch * (~is_nonmetal)
        + 0.36 * scar * (~is_nonmetal)
        + 0.12 * thread
        + 0.35 * brocade
    )
    height = (
        0.014 * grain
        + 0.045 * mid
        + 0.036 * salt
        - 0.08 * scratch * (~is_nonmetal)
        + 0.07 * edge * (~is_nonmetal)
        - 0.07 * line * (~is_nonmetal)
        + 0.03 * thread
        + 0.06 * brocade
    )
    dy, dx = np.gradient(height)
    normal = norm(np.stack([-dx * 2.0, dy * 2.0, np.ones_like(dx)], -1))

    albedo = base * bright[..., None] + (patina * 0.42 + (edge + scar) * (~is_nonmetal))[..., None] * A([22, 10, 4])

    rough = np.clip(
        A([0.56, 0.60, 0.44, 0.88, 0.52, 0.50, 0.82, 0.64])[t]
        + 0.04 * mid
        + 0.03 * grain
        + 0.045 * broad
        - 0.15 * edge * (~is_nonmetal),
        0.22,
        0.96,
    )
    metal = np.clip(
        A([0.80, 0.76, 0.84, 0.02, 0.78, 0.08, 0.04, 0.48])[t] - 0.14 * patina * (~is_nonmetal),
        0.0,
        0.95,
    )
    # Signed micro-relief in Alpha centered at 128 (zero relief on leather/cloth so gearFinish.js never polishes them!)
    relief_signed = np.clip(height * 3.6, -1.0, 1.0) * (~is_nonmetal)
    relief_byte = np.clip(128.0 + 127.0 * relief_signed, 0.0, 255.0)
    orm_rgba = np.stack([np.full_like(u, 255.0), rough * 255.0, metal * 255.0, relief_byte], -1)

    # Keep 1024x512 crisp JPEG albedo (~85 KB); 512x256 lossless ORM+Relief & Normal (~150 KB each)
    col = tex(albedo, 'Forged iron', jpeg_quality=92)
    mr = tex(downsample_2x(orm_rgba), 'Oxides')
    nor_ds = downsample_2x(normal)
    nor_ds = norm(nor_ds)
    nor = tex(127.5 * (1.0 + nor_ds), 'Hammer marks')

    # Rich saturated volcanic orange-amber Embers map on tile 5 (with subtle organic lava turbulence)
    magma_heat = np.clip(0.82 + 0.16 * mid + 0.08 * broad, 0.55, 1.0)
    em_rgb = (t == 5)[..., None] * (magma_heat[..., None] * A([255.0, 84.0, 10.0]))
    em = tex(downsample_2x(em_rgb), 'Embers')

    g['materials'].append(
        dict(
            name='Ceniza_Viva',
            extras={'dragonPBR': 2},
            doubleSided=True,
            emissiveTexture=em,
            emissiveFactor=[1.0, 1.0, 1.0],
            normalTexture={**nor, 'scale': 0.62},
            pbrMetallicRoughness=dict(
                baseColorTexture=col,
                metallicRoughnessTexture=mr,
                roughnessFactor=1.0,
                metallicFactor=1.0,
            ),
        )
    )


lacquer()
R, D, G, S, B, E, L, W = range(8)


def batch():
    global V, N, U, J, I, strip
    V, N, U, J, I, strip = [], [], [], [], [], []


def vertex(p, n, c, u, v):
    V.append(p)
    N.append(n)
    U.append([(c % 4 + 0.04 + 0.92 * u) / 4.0, (c // 4 + 0.04 + 0.92 * v) / 2.0])
    J.append([bone, 0, 0, 0])
    return len(V) - 1


def end(detail):
    vv = A(V)
    nn = norm(A(N))
    uv = A(U)
    idx = np.array(I).reshape(-1, 3)
    h, i, j = idx.T
    ab = vv[i] - vv[h]
    ac = vv[j] - vv[h]
    u, v = (uv[i] - uv[h]).T
    s, t = (uv[j] - uv[h]).T
    det = u * t - v * s
    inv = np.divide(1.0, det, out=np.zeros_like(det), where=abs(det) > 1e-10)
    ta = (ab * t[:, None] - ac * v[:, None]) * inv[:, None]
    bi = (ac * u[:, None] - ab * s[:, None]) * inv[:, None]
    T = np.zeros_like(vv)
    F = np.zeros_like(vv)
    for q in (h, i, j):
        np.add.at(T, q, ta)
        np.add.at(F, q, bi)
    T -= np.sum(T * nn, axis=1)[:, None] * nn
    bad = np.linalg.norm(T, axis=1) < 1e-6
    T[bad] = np.cross(nn[bad], np.eye(3)[np.argmin(abs(nn[bad]), axis=1)])
    T = norm(T)
    tan = np.column_stack([T, np.where((np.cross(nn, T) * F).sum(axis=1) < 0, -1.0, 1.0)])
    assert len(V) < 65536 and np.all(np.linalg.norm(nn, axis=1) > 0.99)
    attr = dict(
        POSITION=put(vv, 'f4', position=True),
        NORMAL=put(nn, 'f4'),
        TANGENT=put(tan, 'f4'),
        TEXCOORD_0=put(uv, 'f4'),
        JOINTS_0=put(J, 'u1'),
        WEIGHTS_0=put([[1, 0, 0, 0]] * len(V), 'f4'),
    )
    ext = dict(dragonStrips=strip) if detail else dict(dragonQuarters=True)
    mesh['primitives'].append(dict(attributes=attr, indices=put(I, 'u2', index=True), material=0, extras=ext))
    print(f"  {mesh['name']:<12} {'detail' if detail else 'core  '}: {len(I)//3:5d} tris ({len(V):4d} verts)")


def save():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    bin_buf.extend(bytes(-len(bin_buf) % 4))
    g['buffers'] = [dict(byteLength=len(bin_buf))]
    data = json.dumps(g, separators=(',', ':')).encode()
    data += b' ' * (-len(data) % 4)
    pack = lambda x: struct.pack('<I', x)
    glb = b'glTF' + pack(2) + pack(28 + len(data) + len(bin_buf)) + pack(len(data)) + b'JSON' + data + pack(len(bin_buf)) + b'BIN\0' + bin_buf
    OUT_PATH.write_bytes(glb)
    print(f"=> Wrote {OUT_PATH.relative_to(ROOT)} ({len(glb)/1024:.1f} KB)")


def frame(index, center=None, angle=0, axis=None):
    global bone, O, X, Y, Z
    bone = index
    O = A(center) if center is not None else M[index, :3, 3].astype(float)
    Z = norm(A(axis if axis is not None else [0, 0, 1]))
    Y = norm(np.cross(Z, A([cos(angle), sin(angle), 0])))
    X = np.cross(Y, Z)


def place(p):
    return O + p[0] * X + p[1] * Y + p[2] * Z


def limb(i, j, angle):
    v = M[i, :3, 3] - M[j, :3, 3]
    frame(i, angle=angle, axis=v)
    return np.linalg.norm(v)


def tri(a, b, c, ab, bc, ca):
    I.extend((a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca))


def shell(rows, c, n=8, shape=None):
    ring = []
    rows = [list(r) + [0] * (5 - len(r)) for r in rows]
    for j in range(2 * len(rows) - 1):
        a = A(rows[j // 2])
        b = A(rows[(j + 1) // 2])
        r = (a + b) * 0.5
        row = []
        for i in range(2 * n + 1):
            t = pi * (i / n - 1)
            z, rx, ry = r[:3]
            ox, oy = r[3:5] if len(r) >= 5 else (0, 0)
            p = A([rx * sin(t) + ox, -ry * cos(t) + oy, z])
            if shape is not None:
                p = shape(p, t, j / (2 * len(rows) - 2))
            row.append(place(p))
        ring.append(row)
    grid = A(ring)
    dv, du = np.gradient(grid, axis=(0, 1))
    du[:, 0] = du[:, -1] = (grid[:, 1] - grid[:, -2]) * 0.5
    normals = norm(np.cross(du, dv))
    mark = len(V)
    stride = 2 * n + 1
    for j, row in enumerate(grid):
        for i, p in enumerate(row):
            vertex(p, normals[j, i], c, i / (2 * n), j / (len(grid) - 1))
    for j in range(0, len(grid) - 1, 2):
        for i in range(0, 2 * n, 2):
            a = mark + j * stride + i
            b = a + 2
            f = a + 2 * stride
            h = f + 2
            tri(a, b, h, a + 1, b + stride, a + stride + 1)
            tri(a, h, f, a + stride + 1, f + 1, a + stride)


def tube(path, c, n=7, flat=1, up=(0, 0, 1)):
    strip.append([len(I), len(V), len(path), n])
    pts = A([place(p) for p in path])
    last = None
    e = norm(place(up) - O)
    for l, p in enumerate(pts):
        t = norm(pts[min(len(pts) - 1, l + 1)] - pts[max(0, l - 1)])
        if abs(t @ e) > 0.998:
            e = np.eye(3)[np.argmin(abs(t))]
        b = norm(np.cross(t, e))
        e = norm(np.cross(b, t))
        ring = []
        for i in range(n):
            a = 2 * pi * i / n
            h = cos(a) * e
            w = sin(a) * b
            ring.append(vertex(p + path[l][3] * (h * flat + w), norm(h / flat + w), c, 0.5 + 0.48 * cos(a), l / (len(pts) - 1)))
        if last:
            for i in range(n):
                j = (i + 1) % n
                I.extend([last[i], last[j], ring[i], ring[i], last[j], ring[j]])
        last = ring
    for ix, sgn in [(len(V) - len(pts) * n, -1), (len(V) - n, 1)]:
        for j in range(1, n - 1):
            I.extend([ix, ix + j + (sgn < 0), ix + j + (sgn > 0)])


def curve(ctrl, c=G, n=7, steps=8, flat=1):
    a = A(ctrl)
    m = len(a) - 1
    tube(
        [sum(math.comb(m, j) * (1 - t) ** (m - j) * t ** j * q for j, q in enumerate(a)) for t in np.linspace(0, 1, steps + 1)],
        c,
        n,
        flat,
    )


def band(z, rx, ry, c=G, r=0.54, ofs=0, drop=0, Ns=18):
    tube([[rx * sin(a), ofs - ry * cos(a), z - drop * max(0, cos(a)) ** 5, r] for a in np.linspace(-pi, pi, Ns + 1)], c, 6)


def crest(s, ctrl, col, n=7, steps=7, flat=1):
    curve([[x * s, y, z, r] for x, y, z, r in ctrl], col, n, steps, flat)


def point(p, t, v):
    p[2] -= max(cos(t), 0) ** 5 * 3.8 * (1 - v)
    return p


def plate(s, pts, c=R, b=G, h=1.5):
    pts = A(pts)
    mid = pts.mean(axis=0)
    N_pts = len(pts)
    for k, (scale, lift) in enumerate([(1, -0.4), (0.96, 0.26), (0.88, 0.36), (0.02, h)]):
        ring = mid + (pts - mid) * scale
        ring[:, 1] -= lift
        if k:
            for j in range(N_pts):
                q = (j + 1) % N_pts
                p1, p2, p3, p4 = [place([s * x, y, z]) for x, y, z in [prev[j], prev[q], ring[j], ring[q]]]
                n = norm(np.cross(p2 - p1, p3 - p1))
                reverse = n @ Y > 0
                if reverse:
                    n = -n
                color = [D, D, b, c][k]
                a = len(V)
                for l, p in enumerate([p1, p2, p3, p4]):
                    vertex(p, n, color, 0.12 + 0.76 * ((j + l % 2) / N_pts), 0.05 + 0.9 * (l // 2))
                I.extend([a, a + 2, a + 1, a + 2, a + 3, a + 1] if reverse else [a, a + 1, a + 2, a + 2, a + 1, a + 3])
        prev = ring


def seam(s, pts, c=E, w=0.32):
    tube([[x * s, y, z, w * (0.25 if j in (0, len(pts) - 1) else 1.0)] for j, (x, y, z) in enumerate(pts)], c, 6)


def head(detail):
    frame(20)
    if not detail:
        shell([[-5, 7, 7], [1, 8, 8], [14, 8, 8]], L)
        shell([[0, 6, 7], [5, 9, 10], [14, 10, 11], [20, 10, 10], [26, 6, 7], [28, 0.2, 0.2]], W, 10)
        shell([[1, 8, 10, 0, -2], [7, 9, 12, 0, -1], [11, 10, 11, 0, -1]], D, 10, point)

        def brow(p, t, v):
            p[1] -= 3.7 * max(cos(t), 0) ** 12 * (1 - v)
            p[2] -= 4.7 * max(cos(t), 0) ** 6 * (1 - v)
            return p

        shell([[16, 11.1, 12.6], [17, 11.5, 13], [21, 10.3, 11.5], [26, 6.6, 8], [29, 0.15, 0.2]], R, 12, brow)
        for s in [-1, 1]:
            shell(
                [
                    [17, 3.6, 4, s * 8, 1],
                    [22, 3.8, 4, s * 10, 2],
                    [25, 3, 3, s * 14, 3],
                    [28, 2.1, 2.2, s * 16, 6],
                    [32, 1.1, 1.2, s * 16.8, 9],
                    [36, 0.11, 0.12, s * 15, 12],
                ],
                D,
                7,
            )
    else:
        for s in [-1, 1]:
            plate(s, [(0.45, -16, 9.7), (8, -11, 13.6), (10.8, -4, 13), (9, -5, 4), (1.1, -14, -0.3)], R, B, 1.2)
            plate(s, [(8, -10, 14), (11, -4, 18), (10, 5, 15), (8, 4, 3), (6, -9, 1)], D, R)
            seam(s, [(0, -16.8, 11.6), (5, -13.4, 13.5), (9, -8, 15.5), (11.4, -2, 16.3)], B, 0.34)
            seam(s, [(0.6, -16.5, 10), (1, -15.7, 5), (1.2, -14.7, -0.4)], B, 0.28)
            # Fierce angled volcanic eye slits tucked right beneath the overhanging gothic brow!
            seam(s, [(1.3, -15.2, 10.9), (4.2, -13.3, 12.2), (6.9, -11.2, 13.4)], E, 0.56)
            for j in range(3):
                x = 2.6 + j * 1.45
                seam(s, [(x, -17.2 + 0.53 * x, 8 + j * 0.45), (x + 0.35, -16.2 + 0.53 * x, 4 + j * 0.4)], W, 0.21)
        curve([(0, -16.8, 11.5, 0.23), (0, -12, 27, 1), (0, -5, 28, 1), (0, 2, 31, 0.07)], B, 6, 10)


def torso(detail):
    global X, Y, Z
    frame(17)
    if not detail:
        shell([[-6, 15, 11], [4, 16, 12], [14, 17, 12], [28, 18, 13]], L)
        for j in range(4):
            z = 3 + j * 4.8
            shell([[z, 16 + j, 12.5 + j * 0.7], [z + 0.7, 17 + j, 13 + j * 0.7], [z + 6, 16 + j, 12.4 + j * 0.7]], D if j % 2 else R, 10, point)
    else:
        for j in range(4):
            band(3.8 + j * 4.8, 17 + j, 13 + j * 0.7, B, 0.23, 0, 3.9)
    frame(18, angle=-0.08)
    if not detail:
        shell([[-3, 17, 13], [6, 21, 15], [16, 23, 16], [23, 21, 14], [28, 9, 9]], D, 10)
        shell([[0, 18, 14], [8, 22, 16], [17, 24, 17], [23, 21, 15], [27, 12, 10]], R, 12, point)
        shell([[23, 13, 11], [28, 11, 10], [32, 12, 11], [33, 9, 8]], D, 10, point)
    else:
        band(31, 12, 11, B, 0.34, 0, 3.5)
        for s in [-1, 1]:
            for j in range(3):
                z = 4 + j * 5
                plate(s, [(0, -17, z - 5), (9, -16, z + 2), (21, -8, z + 5), (17, -11, z - 1), (8, -16, z - 4), (0, -17, z - 9)], D if j == 0 else R, B, 2.3)
            plate(s, [(0, -17, 22), (10, -15, 26), (19, -10, 24), (23, -6, 18), (15, -14, 13), (7, -17, 11), (0, -18, 4)], R, B, 3.2)
            seam(s, [(0, -17.8, 24), (7, -16, 26), (14, -12, 27), (22, -4, 23)], B, 0.46)
            plate(s, [(0, -20, 21), (2, -20.4, 19), (8, -20, 11), (3.4, -20.6, 14), (0.1, -20, 9), (1.5, -20.4, 16)], G, B, 0.85)
            for j in range(3):
                crest(s, [(0, 15, j * 5, 1.2), (11, 17, 3 + j * 5, 1.4), (21, 11, 9 + j * 5, 0.13)], D)
        # Sculpted chest volcanic fissures (cold ash at +0..+6, incandescent magma at +10..+15!)
        seam(-1, [(16, -13, 23), (12, -17, 19), (13, -17, 17), (8, -19.6, 12), (9, -18.6, 10), (6, -18, 8)], E, 0.42)
        seam(1, [(14, -15, 12), (11, -17, 9), (11, -17, 7), (8, -18, 6), (6, -18, 2), (3, -18, 0)], E, 0.40)
        seam(1, [(16, -13.2, 22), (12, -16.8, 18.5), (9, -18.5, 14.5)], E, 0.34)
    for s, i in [(-1, 26), (1, 35)]:
        length = limb(i, i + 1, 0.2 if s < 0 else -0.24)
        if not detail:
            shell([[-length - 2, 6, 6], [-length * 0.76, 8, 8], [-length * 0.35, 10, 10], [-3, 10, 10], [3, 7, 7]], L)
            for j in range(2):
                z = -length + 3 + 7 * j
                shell([[z, 8 + j, 8 + j], [z + 2, 9.3 + j, 9.4 + j], [z + 9, 8 + j, 8 + j]], D, 7)
        else:
            for j in range(2):
                band(-length + 4 + j * 7, 9.4 + j, 9.6 + j, G, 0.47)
        frame(i)
        scale = 1.17 if s < 0 else 0.82
        if not detail:
            for j in range(3):
                z = -12 + j * 6
                cx = s * (7 - j)
                shell([[z, 12 * scale, 14 * scale, cx, 0], [z + 1, 13 * scale, 15 * scale, cx, 0], [z + 9, 10 * scale, 12 * scale, cx, 0], [z + 14, 0.14, 0.14, cx, 0]], D if j < 2 else R, 9, point)
        else:
            for j in range(3):
                z = -12 + j * 6
                plate(s, [(1, -13 * scale, z + 6), (12 * scale, -12 * scale, z + 10), (18 * scale, -7 * scale, z + 7), (24 * scale, -3, z - 5), (12 * scale, -14 * scale, z), (4, -15 * scale, z - 2)], R if j == 2 else D, B, 3.6)
            if s == 1:
                # Subtle molten seam tucked along layered left pauldron plate
                seam(s, [(6, -12.6, 1.5), (12, -10.8, 3.5), (16, -6.5, 1.5)], E, 0.34)
        if s == 1:
            continue
        X *= 1.11
        Y *= 1.04
        Z *= 1.1
        if not detail:
            shell([[-14, 1, 2, -26, -14], [-8, 6, 7, -21, -13], [1, 10, 11, -15, -10], [10, 12, 12, -10, -6], [16, 7, 8, -6, -2], [18, 0.2, 0.2, -5, -2]], D, 9)
            for j in range(3):
                x = 7 + 6 * j
                z = 10 - j * 3
                shell([[z, 5, 6, -x, -4], [z + 7, 4.5, 4.5, -x - 3, -1], [z + 13, 3, 3, -x - 8, 1], [z + 19, 1.65, 2, -x - 9, 6], [z + 25, 0.12, 0.15, -x - 7, 8]], D, 7)
        else:
            plate(s, [(1, -14, 10), (9, -18, 15), (21, -17, 10), (31, -14, -10), (31, -14, -16), (26, -19, -11), (22, -20, 1), (12, -21, 5)], R, B, 4)
            plate(s, [(19, -20, 2), (25, -19, -5), (30, -15, -18), (22, -19, -12), (20, -20, -6), (14, -22, -1)], D, B, 2)
            plate(s, [(21, -21, 1), (8, -22, 5), (2, -19, 0), (7, -20, -9), (13, -22, -3)], W, D)
            # Dragon skull blazing molten eye + glowing jaw throat + cranial fissure!
            seam(s, [(10, -23.1, 2), (14, -23.5, 1), (19, -22.2, -1)], E, 0.65)
            seam(s, [(17, -19.5, -5.5), (21.5, -19.2, -9.0), (26.5, -16.8, -12.5)], E, 0.52)
            for j in range(3):
                z = 6 - 5 * j
                plate(s, [(17, -22, z), (8, -22, z + 2), (1, -18, z + 8), (-4, -12, z + 10), (1, -17, z), (8, -21, z - 4)], R if j != 1 else D, B, 2)
                crest(s, [(18 + j * 3, -19, -5 - j * 3, 1.35), (20 + j * 3, -20, -10 - j * 3, 0.96), (21 + j * 3, -19, -12 - j * 3, 0.06)], B, 6, 5)
                x = 7 + j * 6
                z = 10 - j * 3
                crest(s, [(x, -10, z, 0.6), (x + 2, -7, z + 12, 0.65), (x + 14, 1, z + 13, 0.3), (x + 7, 8, z + 25, 0.04)], B, 6, 8)
            seam(s, [(3, -16, 14), (7, -20, 12), (8, -20, 9), (12, -22, 7), (13, -22, 4)], E, 0.42)


def legs(detail):
    frame(2)
    if not detail:
        shell([[-15.5, 0.1, 0.1], [-15, 11, 9], [-9, 18.7, 12.8], [1, 19, 13], [7, 15, 11]], W, 9)
        shell([[-4, 19, 14], [-2, 20, 15], [6, 19, 14], [8, 17, 12]], L, 10, lambda p, t, v: p + [0, 0, 3 * sin(t)])
    else:
        seam(1, [(-6, -15, 3), (3, -16, 5), (5, -16, -1), (-5, -15, -3), (-6, -15, 3)], G, 0.74)
        for j in range(6):
            seam(1, [(6 + j * 1.9, -15 + j, 2 + j * 0.3), (7 + j * 1.9, -15 + j, 2 + j * 0.3)], B, 0.64)
    for s, i in [(-1, 10), (1, 3)]:
        h = limb(i, i + 1, 0.24 if s < 0 else -0.20)
        if not detail:
            shell([[-h - 1, 6, 7], [-h + 6, 8, 8], [-25, 9, 10], [-10, 10, 12], [1, 9, 10], [5, 5, 6]], L, 8)
            for j in range(3):
                z = -h + 9 + 8 * j
                shell([[z, 8.4 + j, 9 + j], [z + 1.2, 9 + j, 10 + j], [z + 11, 8.6 + j, 9.6 + j]], D if j != 1 else R, 7, point)

            def hem(p, t, v):
                p[2] += (1 - v) ** 5 * (2 * sin(t * 7) + 3 * sin(t * 3) + s * p[0] * 0.52)
                p[1] += 1.1 * sin(4 * t + v)
                return p

            shell([[-54 + 4 * s, 8, 0.6, -7 * s, -14], [-41, 8, 1, -6 * s, -13], [-19, 7, 1.4, -5 * s, -13], [-4, 6, 1, -5 * s, -12]], S, 11, hem)
        else:
            for j in range(4):
                z = -6 - 7 * j
                x = j * 1.6
                plate(s, [(0, -14, z), (9 + x, -11, z + 4), (12 + x, -4, z + 5), (15 + x, -5, z - 14), (7 + x, -12, z - 7), (2, -14, z - 7)], R if j != 1 else D, B, 2.1)
            # Subtle incandescent lava crack peeking between outer hip tassets!
            seam(s, [(8.5, -12.0, -9), (11.5, -10.8, -16), (13.0, -9.8, -23)], E, 0.34)
            for j in range(2):
                crest(s, [(8, -6, -10, 2), (14, -4, -16, 3), (16, -5, -22 - j * 6, 2), (16, -5, -31 - j * 5, 0.08)], D, 7)


def arms(detail):
    for s, i in [(-1, 27), (1, 36)]:
        h = limb(i, i + 1, 0.34 if s < 0 else -0.34)
        if not detail:
            shell([[-h - 3, 4, 4], [-h, 5.6, 5], [-10, 8, 8], [-2, 7.5, 8], [3, 5, 5]], L)
            shell([[-h + 2, 6.4, 6], [-h + 5, 7.1, 6.8], [-9, 9.3, 9], [0, 11, 10], [2, 8, 8]], R, 8, point)
            shell([[-h - 0.5, 6.1, 6], [-h + 2, 7, 7], [-h + 8, 7.5, 7.4]], D, 8, point)
        else:
            for j in range(2):
                z = -5 - j * 6
                plate(s, [(4, -8, z + 4), (11, -3, z + 9), (9, -4, z), (4, -9, z - 7), (-2, -10, z - 4)], R, B)
            band(-0.25, 11, 10, B, 0.42)
            band(-h + 2, 7, 7, B, 0.56, 0, 3.4)
            crest(s, [(5, 0, -20, 2.6), (12, 1, -15, 3.5), (13, 3, 0, 3), (18, 5, 11, 0.09)], D, 8)
            crest(s, [(6, -3, -18, 0.75), (14, -3, -11, 0.9), (14, 1, 1, 0.7), (18, 5, 11, 0.1)], G)
            plate(1, [(0, -11, 7), (7, -7, -4), (0, -10, -19), (-7, -7, -4)], D, B)
            # Subtle volcanic crack running along gauntlets!
            seam(s, [(6.0, -8.5, -3), (8.2, -7.2, -9.5), (6.4, -8.2, -16)], E, 0.32)
        h = limb(i + 1, i + 2, 0.17 if s < 0 else -0.14)
        if not detail:
            shell([[-h - 4, 0.01, 0.01], [-h - 3, 4, 4], [-h, 6, 5], [-3, 6, 5], [2, 4, 4]], D, 7)
        else:
            for j in range(4):
                y = (j - 1.5) * 2.55
                crest(s, [(3, y, -h + 2, 1.55), (4.5, y, -h - 3, 1.52), (1, y, -h - 6, 1.4), (-3, y, -h - 4, 1.02)], D if j % 2 == 0 else R, 6, 5)
            crest(s, [(-3, -2, -3, 2), (-6, -3, -6, 2), (-5, -2, -12, 1)], R, 7, 5)


def boots(detail):
    for s, i in [(-1, 11), (1, 4)]:
        h = limb(i, i + 1, 0.39 if s < 0 else -0.21)
        if not detail:
            shell([[-h, 6, 6], [-h + 11, 7.5, 7.5], [-18, 10, 10], [-6, 9, 9], [2, 7, 7]], L, 8)
            shell([[-h + 4, 7.2, 7.3], [-h + 10, 8, 8], [-18, 10.6, 11], [-6, 10, 10], [0, 8, 9]], R, 8, point)
            shell([[-9, 9, 8, 0, -3], [0, 11, 10, 0, -4], [8, 9, 6, 0, -6], [15, 0.1, 0.2, 0, -10]], D, 7, point)
        else:
            for j in [0, 1]:
                band(-h + 6 + j * 4, 7.9 + j * 0.26, 8 + j * 0.25, B, 0.59)
            plate(1, [(0, -12, 14), (9, -10, 1), (0, -15, -13), (-9, -10, 1)], R, B, 4)
            # Subtle molten knee-fissure seam!
            seam(1, [(0, -14.8, -9), (3.8, -12.4, -1), (0, -13.6, 7)], E, 0.30)
            for j in range(3):
                z = -10 - j * 7
                plate(1, [(0, -13 + j * 0.7, z), (8 - j * 0.6, -7, z + 5), (6 - j * 0.45, -7, z - 1), (0, -12 + j * 0.75, z - 9), (-6 + j * 0.45, -7, z - 1), (-8 + j * 0.6, -7, z + 5)], D if j % 2 else R, B, 1.8)
            for k in [-1, 1]:
                crest(k, [(0, -9, -h + 5, 0.5), (4, -9, -24, 1.4), (10, -11, -11, 1.1), (8, -11, 8, 0.16)], G)
                crest(k, [(6, -6, -16, 1.4), (10, -9, -7, 3.1), (11, -10, 5, 1.8), (14, -8, 11, 0.13)], W)
        frame(i + 1, angle=0.42 if s < 0 else 0.17)
        if not detail:
            shell([[-11.05, 0.01, 0.01, 0, -6], [-11, 7.4, 15, 0, -6], [-9, 8.8, 17, 0, -7], [-6, 8.9, 17.4, 0, -7], [-5, 8, 16, 0, -7]], D)
            shell([[-6, 8.7, 17.5, 0, -7], [-2, 8.4, 17.7, 0, -7], [3, 7.7, 12, 0, -3], [8, 6.6, 7, 0, 0]], R, 8)
        else:
            band(-6, 8.9, 17.5, B, 0.68, -7)
            for j in range(3):
                y = -9 - j * 5
                plate(1, [(-7, y, 1 - j), (0, y + 3, 6 - j * 2), (7, y, 1 - j), (6, y - 4, -2 - j), (0, y - 6, 1 - j * 2), (-6, y - 4, -2 - j)], R, B, 1)
                curve([(-7, y, 0 - j * 0.7, 0.86), (-5, y - 3, 6 - j * 2, 0.89), (5, y - 3, 6 - j * 2, 0.89), (7, y, 0 - j * 0.7, 0.86)], G if j == 1 else D, 6, 6)


for slot, fn in zip(['Helm', 'Armor', 'Pants', 'Gloves', 'Boots'], [head, torso, legs, arms, boots]):
    mesh = dict(name='Slot_' + slot, primitives=[])
    g['meshes'].append(mesh)
    for detail in (False, True):
        batch()
        fn(detail)
        end(detail)

save()
