// Turns, zooms and moves the first-person picture, to look at the hands from any side or at what lies outside the player's screen. The gun itself stays where it is.
import { Vector3, type PerspectiveCamera } from 'three';

/** What the camera turns around: about where the hands hold the gun. */
const MID = new Vector3(0.1, -0.17, -0.45);
/** How far down the player looks at first to see their own legs. */
const DOWN = -1;

export class Look {
  private zoom = 1;
  /** Middle of the view, in shares of the player's screen away from its own middle. */
  private x = 0;
  private y = 0;
  /** How far the camera has gone around the gun, in radians. */
  private yaw = 0;
  private pitch = 0;
  /** Set to look around from the eyes instead of around the gun: at the player's own belly and legs. */
  down = false;
  /** Where the eyes point then, and where they start out. */
  nod = DOWN;
  home = DOWN;

  /** frame: outlines the player's screen. range: zoom in powers of two. whole: back to how the game shows it. */
  constructor(private view: HTMLElement, private frame: HTMLElement, private range: HTMLInputElement, private whole: HTMLButtonElement) {
    const canvas = view.querySelector('canvas')!;
    canvas.addEventListener('wheel', (e) => {
      if (!this.on) return;
      e.preventDefault();
      const b = view.getBoundingClientRect(), { w, tall } = this.size, dx = (e.clientX - b.left - b.width / 2) / w, dy = (e.clientY - b.top - b.height / 2) / tall, was = this.zoom;
      // One notch is about 100, however the browser counts.
      this.set(was * 2 ** (-Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode ? 33 : 1))) / 400));
      // The spot under the pointer stays there.
      this.move(dx / was - dx / this.zoom, dy / was - dy / this.zoom);
    }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => { if (this.on) canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.on || !e.buttons) return;
      if (e.buttons === 1 && !e.shiftKey && this.down) {
        this.nod = Math.min(1.5, Math.max(-1.5, this.nod - e.movementY * 0.005));
        this.move(0, 0);
      } else if (e.buttons === 1 && !e.shiftKey) {
        this.yaw -= e.movementX * 0.007;
        this.pitch = Math.min(1.5, Math.max(-1.5, this.pitch - e.movementY * 0.007));
        this.move(0, 0);
      } else this.move(-e.movementX / this.size.w / this.zoom, -e.movementY / this.size.tall / this.zoom);
    });
    range.oninput = () => this.set(2 ** +range.value);
    whole.onclick = () => { this.x = this.y = this.yaw = this.pitch = 0; this.nod = this.home; this.set(1); };
    this.set(1);
  }
  private get on() { return document.body.classList.contains('fp'); }
  /** The player's screen at zoom 1: as wide as the view, in the usual shape of a monitor. */
  private get size() { const w = this.view.clientWidth; return { w, tall: Math.min(this.view.clientHeight, (w * 9) / 16) }; }
  private set(zoom: number) {
    this.zoom = Math.min(2 ** +this.range.max, Math.max(2 ** +this.range.min, zoom));
    this.range.value = String(Math.log2(this.zoom));
    this.move(0, 0);
  }
  private move(x: number, y: number) {
    this.x = Math.min(0.7, Math.max(-0.7, this.x + x));
    this.y = Math.min(0.7, Math.max(-0.7, this.y + y));
    this.whole.disabled = this.zoom === 1 && !this.x && !this.y && !this.yaw && !this.pitch && this.nod === this.home;
  }
  /** Points the camera at the chosen part and puts the outline where the player's screen is. */
  apply(cam: PerspectiveCamera) {
    const { w, tall } = this.size, h = this.view.clientHeight, z = this.zoom, left = w / 2 + (-0.5 - this.x) * w * z, top = h / 2 + (-0.5 - this.y) * tall * z;
    // Whoever looks down takes the gun along, so it stays put on screen.
    const yaw = this.down ? 0 : this.yaw, pitch = this.down ? 0 : this.pitch;
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    cam.position.copy(MID).negate().applyEuler(cam.rotation).add(MID);
    // From another side there is no player's screen to show.
    this.frame.hidden = !!(yaw || pitch);
    this.crop(cam);
    Object.assign(this.frame.style, { left: `${left}px`, top: `${top}px`, width: `${w * z}px`, height: `${tall * z}px` });
  }
  /** Gives a camera the chosen part of the player's screen. */
  crop(cam: PerspectiveCamera) {
    const { w, tall } = this.size, h = this.view.clientHeight, z = this.zoom, left = w / 2 + (-0.5 - this.x) * w * z, top = h / 2 + (-0.5 - this.y) * tall * z;
    cam.aspect = w / tall;
    cam.setViewOffset(w, tall, -left / z, -top / z, w / z, h / z);
  }
}
