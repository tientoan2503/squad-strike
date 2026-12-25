/** Reads one of the game's own files. Goes through fetch, because the shared page is sandboxed and cannot draw images from plain links into 3D. */
const base = import.meta.env.BASE_URL;
export const url = (path: string) => base + path;
export async function file(path: string) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url(path));
      if (r.ok) return r;
      if (i || r.status === 404) throw new Error(`${path}: ${r.status}`);
    } catch (e) { if (i >= 2) throw e; }
    await new Promise((f) => setTimeout(f, 600));
  }
}
export async function picture(path: string, size = 0, flip = true) {
  const o: ImageBitmapOptions = { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  return createImageBitmap(await (await file(path)).blob(), size ? { ...o, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : o);
}
/** Files packed as [header, "gzip in base64"]. */
export async function packed<T>(path: string): Promise<[T, Uint8Array]> {
  const [head, z] = (await (await file(path)).json()) as [T, string], s = atob(z), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return [head, new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())];
}
