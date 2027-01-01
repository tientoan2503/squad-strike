// Which poses the hit zones of each motion belong to (`from` in shared/hitvault.json). Shared by dev/fit.ts, which measures them, and the test that tells when the two have come apart.

/** book: as src/pose.json. One short text that changes with any number of a pose of an agent. */
export function poseSum({ all, own }, agent, motion) {
  let h = 0;
  for (const c of JSON.stringify(Object.entries(own[agent]?.[motion] ?? all[motion]).sort(([a], [b]) => (a < b ? -1 : 1)))) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
