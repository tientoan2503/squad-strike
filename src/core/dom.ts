type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Tiny element builder. Text always goes in as text nodes, so player names cannot inject markup. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') n.className = String(v);
    else if (k === 'style') n.style.cssText = String(v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v as EventListener);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  n.append(...kids.filter((c): c is Node | string => !!c || c === ''));
  return n;
}
export const css = (c: number) => '#' + c.toString(16).padStart(6, '0');
