import * as THREE from 'three';

/**
 * cloth: the colour in the agent's texture that gets replaced.
 * tone: the signature colour it becomes. panel: sleeves and flanks. trim: the thin line where the two meet, and along the trousers.
 * sleeve: where the panel starts, 0 shoulder, 1 elbow, 2 wrist; 3 for none. flank: panels down the sides of the chest.
 * slim: how far the body is drawn out toward long and lean, 0..1.
 */
interface Look { cloth: number; tone: number; panel: number; trim: number; sleeve: number; flank: boolean; slim: number }
export const LOOKS: Record<string, Look> = {
  loi: { cloth: 0xe8742c, tone: 0xc4602f, panel: 0x30343d, trim: 0xffc07a, sleeve: 0.62, flank: true, slim: 1 },
  bong: { cloth: 0x8e54d8, tone: 0x5d4b98, panel: 0x2a2738, trim: 0xb79cff, sleeve: 3, flank: false, slim: 1 },
  cuvo: { cloth: 0x54b04c, tone: 0x557352, panel: 0x39443a, trim: 0xe0c98a, sleeve: 3, flank: false, slim: 0.75 },
  ung: { cloth: 0x3a80d8, tone: 0x3b6ca3, panel: 0xb9c3c9, trim: 0x8fd4ff, sleeve: 0.5, flank: false, slim: 1 },
  voithep: { cloth: 0xc8a050, tone: 0xa88a54, panel: 0x3a3c42, trim: 0xf0d080, sleeve: 3, flank: false, slim: 0.35 },
  role: { cloth: 0xe0b028, tone: 0xc4953a, panel: 0x3b424e, trim: 0xf2ead2, sleeve: 0.45, flank: true, slim: 0.7 },
  hoaho: { cloth: 0xe03c28, tone: 0xa03a31, panel: 0x2c282b, trim: 0xffb14a, sleeve: 0.7, flank: false, slim: 0.9 },
  suong: { cloth: 0xffffff, tone: 0xaebac3, panel: 0x5c7891, trim: 0xa6e6ff, sleeve: 0.55, flank: true, slim: 1 },
  sen: { cloth: 0xffffff, tone: 0xb3c0ba, panel: 0x3c5c60, trim: 0x68e4cd, sleeve: 0.6, flank: true, slim: 1 },
  cong: { cloth: 0xe0509c, tone: 0xa34d80, panel: 0x37303e, trim: 0xffc97a, sleeve: 3, flank: false, slim: 0.85 },
};

/** Shader inputs that dress one agent. */
export function dress(id: string) {
  const l = LOOKS[id], color = (c: number) => ({ value: new THREE.Color(c) });
  return { cloth: color(l.cloth), tone: color(l.tone), panel: color(l.panel), trim: color(l.trim), cut: { value: new THREE.Vector2(l.sleeve, l.flank ? 1 : 0) } };
}
