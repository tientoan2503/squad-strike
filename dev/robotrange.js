// What the sliders for the two arms of the robot are called, how far they go, and the numbers they started with. Centimetres, degrees and percent.
export const ARMS = {
  range: {
    side: { name: 'Sát nhau ← → tách ra', min: 25, max: 80 },
    up: { name: 'Thấp ← → cao', min: -60, max: -5 },
    out: { name: 'Gần ← → xa', min: 15, max: 90 },
    tilt: { name: 'Chúi ← → ngẩng', min: -15, max: 25 },
    toe: { name: 'Thẳng ← → chụm vào', min: -5, max: 30 },
    size: { name: 'Nhỏ ← → to', min: 60, max: 160 },
  },
  first: { side: 56, up: -33, out: 56, tilt: 6, toe: 7, size: 112 },
};
