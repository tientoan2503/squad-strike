"""Repaints scanned surfaces (CC0, polyhaven.com) by hand, so to speak: small noise is gathered into brush dabs, colours are pulled
into one palette and light is picked out along the edges. Writes the same two images per material as paint.py.

  STYLE_WORK=<folder for the scans> Blender -b --factory-startup -P art/stylise.py -- [names...]
"""
import os, subprocess, sys
import numpy as np
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import SIZE, mix, noise, rgb, save, step

WORK = os.environ.get('STYLE_WORK') or '/tmp/scans'
PATH = os.environ | dict(PATH='/opt/homebrew/bin:/usr/local/bin:' + os.environ.get('PATH', ''))


def scan(asset, kind, turn=False):
    """One channel set of a scan as an array 0..1."""
    jpg, ppm = f'{WORK}/{asset}-{kind}.jpg', f'{WORK}/{asset}-{kind}.ppm'
    if not os.path.exists(jpg):
        subprocess.run(['curl', '-sf', '--max-time', '90', f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{kind}_1k.jpg', '-o', jpg], check=True)
    subprocess.run(['magick', jpg, '-resize', f'{SIZE}x{SIZE}!', '-depth', '8', '-type', 'TrueColor', ppm], check=True, env=PATH)
    a = np.frombuffer(open(ppm, 'rb').read()[-SIZE * SIZE * 3:], np.uint8).reshape(SIZE, SIZE, 3) / 255; os.remove(ppm)
    return np.rot90(a) if turn else a


def soft(a, r):
    """Box blur of radius r that wraps around the edges."""
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([np.take(a, range(-r - 1, 0), ax), a, np.take(a, range(r), ax)], ax), ax); n = a.shape[ax]
        a = (np.take(c, np.arange(n) + 2 * r + 1, ax) - np.take(c, np.arange(n), ax)) / (2 * r + 1)
    return a


def dabs(a, r, sharp=8):
    """Every pixel takes the colour of the calmest patch around it, which leaves dabs with clean edges."""
    g = a.mean(-1); m, v = soft(a, r), np.sqrt(np.maximum(soft(g * g, r) - soft(g, r) ** 2, 0)); out, total = 0, 0
    for k in range(8):
        t = k * np.pi / 4; d = (round(np.sin(t) * r), round(np.cos(t) * r)); w = 1 / (1e-4 + np.roll(v, d, (0, 1)) * 12) ** sharp
        out = out + np.roll(m, d, (0, 1)) * w[..., None]; total = total + w
    return out / total[..., None]


def palette(v, *colours):
    v = np.clip(v, 0, 1) * (len(colours) - 1); i = np.minimum(v.astype(int), len(colours) - 2); c = np.array([rgb(q) for q in colours])
    return mix(c[i], c[i + 1], v - i)


# name: scan, dab size, colours from dark to light, share of the scan's own hue, strength of the relief
SCANS = dict(
    adobe=('rough_plaster_broken', 6, (0xa87a50, 0xc39866, 0xdab481, 0xe8c896, 0xf3dcb0), .16, 1.0),
    stucco=('patterned_clay_plaster', 5, (0xb09a80, 0xd8c6aa, 0xeadcc2, 0xf3e8d2, 0xfbf3e2), .10, 1.5),
    ashlar=('sandstone_blocks_08', 6, (0x8a6840, 0xc49a62, 0xdcb880, 0xe8ca96, 0xf4deb2), .25, 1.3),
    rubble=('sandstone_blocks_05', 5, (0x4e3626, 0x8f6c4c, 0xc09a70, 0xdcbd92, 0xf2dcb6), .25, .9),
    mudbrick=('white_sandstone_bricks_03', 5, (0x5a3222, 0x96553a, 0xbd7450, 0xd3926a, 0xe6b48c), .10, 1.0),
    sandrock=('sandstone_blocks_04', 6, (0xa07a50, 0xc9a478, 0xddbf94, 0xe9d0a8, 0xf4e2c0), .20, 1.2),
    sand=('sand_01', 6, (0xa87a48, 0xc89c62, 0xd9b07a, 0xe4c08c, 0xefd3a2), .16, .8),
    patio=('patio_tiles', 5, (0x6e3c22, 0xb06c42, 0xc98555, 0xd99b6a, 0xecb98a), .20, 1.2),
    cobble=('cobblestone_floor_04', 5, (0x5c4e42, 0x8e8072, 0xada08e, 0xc4b7a2, 0xdacdb8), 0, .8),
    fan=('floor_pattern_01', 5, (0x4e4234, 0x8c7c66, 0xb09e82, 0xcab89a, 0xe2d2b4), .12, .9),
    terra=('patterned_terracotta_tiling', 5, (0x2e2a30, 0x7c4230, 0xa65a3e, 0xbf7452, 0xd89a72), .25, 1.0),
    marble=('sandstone_blocks_08', 6, (0x9a948a, 0xcfc8bc, 0xe4ded2, 0xf0ebe0, 0xfaf6ee), .08, 1.3),
    tiles=('clay_roof_tiles_02', 4, (0x5a5654, 0x969190, 0xbcb7b4, 0xd8d3d0, 0xf0ecea), .04, 1.2),
    grass=('leafy_grass', 5, (0x4e5a2e, 0x7c8a44, 0x9caa5a, 0xb8c274, 0xd2d894), .15, .8),
    oldpaint=('blue_painted_planks', 4, (0x5a5a5a, 0x949494, 0xbcbcbc, 0xd6d6d6, 0xeeeeee), 0, 1.0),
)


def restyle(asset, r, colours, own, relief, turn=False):
    c, n, rough = scan(asset, 'diff', turn), scan(asset, 'nor_gl', turn), scan(asset, 'rough', turn)[..., 0]
    nx, ny = (n[..., 0] * 2 - 1) * relief, (n[..., 1] * 2 - 1) * relief
    if turn: nx, ny = -ny, nx
    # Slow changes across the scan go, so that the repeat does not show; what is left is stretched to the whole palette.
    g = c @ [.3, .6, .1]; g = g - (soft(g, 160) - g.mean()) * .7
    d = dabs(dabs(np.concatenate([c, g[..., None]], -1), r), max(2, r - 2)); lo, hi = np.percentile(d[..., 3], (1, 99)); v = np.clip((d[..., 3] - lo) / (hi - lo), 0, 1)
    v = v * .85 + noise(3, 3, len(asset), 2) * .15
    hue = d[..., :3] / np.maximum(d[..., :3].mean(-1, keepdims=True), .02); hue = hue / hue.mean((0, 1))
    out = palette(v, *colours) * (1 + (hue - 1) * own)
    # Painted light: from above and a little from the left, with dark joints.
    e = soft(np.stack([nx, ny], -1), 1); lit = np.clip(e[..., 1] * .75 - e[..., 0] * .35, -.6, .6)
    out = out * (1 + lit * .42)[..., None]
    return out, soft(np.stack([nx, ny], -1), 1), np.clip(soft(rough, 3) * .5 + .42, 0, 1)


def oldpaint(*a):
    """Upright boards under flaking paint: the paint is grey and takes the map's colour, the wood below keeps its own."""
    c, n, rough = restyle(*a, turn=True); raw = scan(a[0], 'diff', True); d = dabs(raw, 3)
    bare = step(.02, -.05, d[..., 2] - d[..., 0]); wood = palette(np.clip(d.mean(-1) * 2.2, 0, 1), 0x4a2f1c, 0x7d5333, 0xa87848, 0xc89a66)
    return mix(c, wood, bare), n, mix(rough[..., None], np.full((SIZE, SIZE, 1), .9), bare)[..., 0]


if __name__ == '__main__':
    out = os.environ.get('TEX_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex')
    os.makedirs(out, exist_ok=True); os.makedirs(WORK, exist_ok=True)
    for name in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) or SCANS:
        c, n, rough = (oldpaint if name == 'oldpaint' else restyle)(*SCANS[name])
        save(c, f'{out}/{name}_c.webp', 82)
        save(np.stack([np.clip(n[..., 0], -1, 1) * .5 + .5, np.clip(n[..., 1], -1, 1) * .5 + .5, rough], -1), f'{out}/{name}_n.webp', 82)
        print(name, 'mean', c.mean((0, 1)).round(2), flush=True)
