// Game balance shared by the server and the client.

export const TICK_MS = 50;
export const RESPAWN_MS = 8000;
/** Changing sides in a match: how long since the last hit, and until one may change again. */
export const TURN = { calm: 5000, again: 15000 };
export const PICK_MS = 45000;
/** What ends a match, as the host of a room may set it: kills, and minutes. Whichever comes first. */
export const KILLS = [5, 10, 15, 20, 30, 40, 50, 60, 80, 100], MINUTES = [3, 5, 10, 15, 20, 30], MATCH_MIN = 10;
/** Kills each mode starts out with. */
export const LIMITS = { tdm: 40, squad: 50, ffa: 20, guns: 40 };
/** Whether a mode is fought with guns alone: no skills, no traits, no orbs and no grenades. */
export const gunsOnly = (mode) => mode === 'guns';
export const MAX_PLAYERS = 12;
/** Players per team when everyone takes a different role. */
export const SQUAD = 5;

export const PLAYER = { h: 1.75, hCrouch: 1.25, eye: 1.6, eyeCrouch: 1.1, r: 0.32 };
/** Share of a bullet's damage each part of the body takes. The head uses the multiplier of the weapon instead. */
export const PARTS = { head: 0, neck: 1, chest: 1, belly: 0.9, upper: 0.8, fore: 0.8, thigh: 0.7, shin: 0.7, foot: 0.7 };
export const partDamage = (w, part) => w.dmg * (part === 'head' ? w.head : PARTS[part]);
export const REGEN = { delay: 5000, rate: 18, fastDelay: 2500, fastRate: 36 };

/**
 * dmg: per pellet. head: headshot multiplier. range: metres before falloff starts.
 * spread: half-angle (radians) of the cone a first shot lands in when standing still. bloom: how much a long burst adds, run: how much running adds.
 * scope: a glass that fills the screen: its field of view (degrees) and the spread with it. sight: every other gun is aimed over its own sight, which only narrows the view to this many degrees; what that does to a shot is in src/weapons/gunplay.ts.
 * up / side: how far one shot throws the view (radians); climb: shots until the gun stops rising and starts to wander.
 * free: how a gun climbs and strays from the hip while nobody holds it down, as shares of its up and side; it climbs evenly to the last shot. held: the share of its side it strays by while the mouse holds it down.
 * jolt: how much harder it kicks while running at full speed, over the sight as well. low: how much crouching helps, 1 being what LOW in src/weapons/gunplay.ts says.
 * What is not fired from a gun has none of these four.
 * sidearm: held in both hands in front of the body. quiet: silenced, with a soft report and almost no flash.
 * bolt: milliseconds spent working the bolt after a shot, during which the sight comes off the eye.
 * draw: seconds to take it in hand. aim: seconds until the sight is at the eye. walk: share of the agent's speed left while it is in hand. Without them, see HANDLING.
 */
export const WEAPONS = {
  ar: { name: 'KR-7 Diều Hâu', kind: 'Súng trường', dmg: 25, head: 1.7, rpm: 665, mag: 30, reload: 2.0, auto: true, pellets: 1, spread: 0.0042, bloom: 0.015, run: 0.055, up: 0.0155, side: 0.007, climb: 8, range: 55, sight: 48, free: { up: 0.45, side: 0.12 }, held: 0.55, jolt: 0.3, low: 1 },
  smg: { name: 'V9 Ong Vàng', kind: 'Tiểu liên', dmg: 20, head: 1.5, rpm: 950, mag: 34, reload: 1.7, auto: true, pellets: 1, spread: 0.009, bloom: 0.021, run: 0.03, up: 0.0098, side: 0.0075, climb: 9, range: 28, sight: 55, draw: 0.18, aim: 0.09, free: { up: 0.54, side: 0.1 }, held: 0.5, jolt: 0.16, low: 0.85 },
  sniper: { name: 'LX-50 Trường Tiễn', kind: 'Bắn tỉa lên đạn tay', dmg: 155, head: 2, rpm: 44, mag: 5, reload: 3.0, auto: false, pellets: 1, spread: 0.075, bloom: 0, run: 0.05, up: 0.075, side: 0.012, climb: 9, range: 220, scope: { fov: 16, spread: 0.0003 }, bolt: 1050, free: { up: 0.8, side: 0.1 }, held: 0.4, jolt: 0.45, low: 1.2 },
  lmg: { name: 'M90 Búa Tạ', kind: 'Súng máy', dmg: 30, head: 1.4, rpm: 665, mag: 100, reload: 4.0, auto: true, pellets: 1, spread: 0.011, bloom: 0.012, run: 0.06, up: 0.0145, side: 0.0085, climb: 12, range: 65, sight: 55, draw: 0.45, aim: 0.25, walk: 0.93, free: { up: 0.34, side: 0.18 }, held: 0.75, jolt: 0.5, low: 1.4 },
  shotgun: { name: 'Q12 Phá Cửa', kind: 'Súng hoa cải', dmg: 18, head: 1.3, rpm: 78, mag: 7, reload: 2.4, auto: false, pellets: 9, spread: 0.045, bloom: 0, run: 0.014, up: 0.07, side: 0.014, climb: 9, range: 11, sight: 60, free: { up: 0.8, side: 0.15 }, held: 0.5, jolt: 0.25, low: 0.9 },
  pdw: { name: 'TZ-4 Mạch Vòng', kind: 'Súng tự vệ', dmg: 21, head: 1.5, rpm: 800, mag: 36, reload: 2.0, auto: true, pellets: 1, spread: 0.0075, bloom: 0.018, run: 0.038, up: 0.0118, side: 0.006, climb: 9, range: 36, sight: 52, draw: 0.2, aim: 0.1, free: { up: 0.5, side: 0.08 }, held: 0.45, jolt: 0.12, low: 0.9 },
  br: { name: 'G58 Nanh Hổ', kind: 'Súng trường nặng', dmg: 40, head: 1.7, rpm: 390, mag: 20, reload: 2.3, auto: true, pellets: 1, spread: 0.0035, bloom: 0.02, run: 0.065, up: 0.026, side: 0.011, climb: 6, range: 60, sight: 45, free: { up: 0.5, side: 0.14 }, held: 0.6, jolt: 0.4, low: 1.1 },
  dmr: { name: 'S21 Mắt Ưng', kind: 'Súng trường thiện xạ', dmg: 65, head: 2.0, rpm: 220, mag: 12, reload: 2.1, auto: false, pellets: 1, spread: 0.02, bloom: 0.012, run: 0.055, up: 0.034, side: 0.009, climb: 6, range: 110, scope: { fov: 28, spread: 0.0012 }, free: { up: 0.75, side: 0.15 }, held: 0.55, jolt: 0.42, low: 1.2 },
  carbine: { name: 'C3 Sương Giá', kind: 'Súng trường giảm thanh', dmg: 23, head: 1.7, rpm: 750, mag: 30, reload: 2.1, auto: true, pellets: 1, spread: 0.0038, bloom: 0.014, run: 0.05, up: 0.0128, side: 0.0055, climb: 9, range: 42, sight: 50, quiet: true, free: { up: 0.46, side: 0.08 }, held: 0.45, jolt: 0.24, low: 1.05 },
  drumgun: { name: 'D8 Trống Đồng', kind: 'Tiểu liên băng trống', dmg: 24, head: 1.4, rpm: 750, mag: 50, reload: 2.8, auto: true, pellets: 1, spread: 0.008, bloom: 0.018, run: 0.034, up: 0.0135, side: 0.0065, climb: 10, range: 30, sight: 55, draw: 0.22, aim: 0.11, free: { up: 0.58, side: 0.14 }, held: 0.58, jolt: 0.24, low: 0.95 },
  pistol: { name: 'P45 Dự Phòng', kind: 'Súng lục', dmg: 30, head: 1.9, rpm: 360, mag: 12, reload: 1.3, auto: false, pellets: 1, spread: 0.005, bloom: 0.016, run: 0.022, up: 0.021, side: 0.007, climb: 6, range: 25, sight: 58, sidearm: true, free: { up: 0.8, side: 0.2 }, held: 0.6, jolt: 0.14, low: 0.7 },
  revolver: { name: 'R6 Sấm Rền', kind: 'Súng lục ổ quay', dmg: 55, head: 2, rpm: 150, mag: 6, reload: 2.2, auto: false, pellets: 1, spread: 0.0045, bloom: 0.022, run: 0.045, up: 0.05, side: 0.01, climb: 6, range: 40, sight: 52, sidearm: true, free: { up: 0.85, side: 0.12 }, held: 0.5, jolt: 0.28, low: 0.75 },
  beam: { name: 'Lôi quang', kind: 'Luồng sét', dmg: 17, head: 1.5, rpm: 900, mag: 1, reload: 0, auto: true, pellets: 1, spread: 0, bloom: 0, run: 0, up: 0.0012, side: 0.002, climb: 9, range: 45 },
  blade: { name: 'Phi đao', kind: 'Lưỡi dao', dmg: 75, head: 2, rpm: 170, mag: 5, reload: 0, auto: false, pellets: 1, spread: 0.002, bloom: 0, run: 0, up: 0.004, side: 0.002, climb: 9, range: 60, sidearm: true, quiet: true },
  mpistol: { name: 'A9 Liên Thanh', kind: 'Súng lục liên thanh', dmg: 17, head: 1.5, rpm: 900, mag: 20, reload: 1.7, auto: true, pellets: 1, spread: 0.011, bloom: 0.018, run: 0.026, up: 0.013, side: 0.0095, climb: 8, range: 15, sight: 60, sidearm: true, free: { up: 0.5, side: 0.2 }, held: 0.7, jolt: 0.2, low: 0.65 },
};

/** draw, aim and walk of a gun that has none of its own; glass: aim of one with a scope. */
const HANDLING = { draw: 0.27, aim: 0.144, glass: 0.21, walk: 1 };
/** Firing without aiming: how many times as wide the shots scatter and as hard the gun kicks as its numbers say. Not the spread of guns with a scope, which is that of the hip already, nor that of pellets, which is the pattern of a shotgun. */
export const HIP = { spread: 2.5, kick: 2 };
/** HIP for one gun. What is not fired from a gun kicks as its numbers say. */
export const hipOf = (w) => ({ spread: w.sight && w.pellets === 1 ? HIP.spread : 1, kick: w.sight || w.scope ? HIP.kick : 1 });
export const handlingOf = (w) => ({ draw: w.draw ?? HANDLING.draw, aim: w.aim ?? (w.scope ? HANDLING.glass : HANDLING.aim), walk: w.walk ?? HANDLING.walk });

/**
 * Thrown and fired projectiles. reach: comes down on the very point somebody looks at, up to this many metres away; without it, flies straight at it.
 * near: how fast it travels to a point right in front, usually slower than to one far away.
 * impact: goes off on first contact, otherwise after `fuse` seconds. bursts: goes off in the air, this high above that point. bounces: how often it goes off and flies on.
 */
export const PROJ = {
  nade: { speed: 26, grav: 18, reach: 34, fuse: 2.8, impact: false, radius: 6.5, dmg: 180 },
  bolt: { speed: 34, grav: 1.5, fuse: 3, impact: true, bounces: 1, radius: 3.8, dmg: 55 },
  magnet: { speed: 23, grav: 16, reach: 28, fuse: 4, impact: true, radius: 7, dmg: 0 },
  rocket: { speed: 32, up: 0.5, grav: 2, fuse: 4, impact: true, radius: 7, dmg: 200 },
  ember: { speed: 0, grav: 14, fuse: 4, impact: true, radius: 2.8, dmg: 45 },
  flash: { speed: 28, near: 18, grav: 12, reach: 28, bursts: 1.7, fuse: 0.9, impact: false, radius: 30, dmg: 0 },
  molotov: { speed: 23, grav: 16, reach: 28, fuse: 4, impact: true, radius: 0, dmg: 0 },
  thorns: { speed: 23, grav: 16, reach: 28, fuse: 4, impact: true, radius: 0, dmg: 0 },
  keg: { speed: 20, grav: 16, reach: 20, fuse: 4, impact: true, radius: 0, dmg: 0 },
  disc: { speed: 34, near: 24, grav: 7, reach: 40, fuse: 4, impact: true, sticks: true, radius: 0, dmg: 0 },
  lance: { speed: 28, grav: 0, fuse: 1.15, impact: true, falls: 32, radius: 4.2, dmg: 0 },
};

export const SHIELD = { w: 3.6, h: 2.5, t: 0.12, dist: 1.6 };
export const TURRET = { hp: 110, dmg: 6, every: 200, range: 18, r: 0.35, h: 1.1 };
/** span: how far it reaches to each side, high: above the ground, hold and seen: milliseconds. */
export const WIRE = { arm: 700, span: 4.5, high: 0.42, hold: 1500, seen: 2500, max: 2 };
export const FIRE = { radius: 3, dps: 30 };
/** Fire bored through a wall. thick: the thickest wall it gets through, out: how far behind the wall it bursts, delay and gap: milliseconds. */
export const DRILL = { reach: 14, thick: 8, out: 1.7, delay: 1000, count: 3, gap: 550, radius: 3.6, dmg: 48 };
export const SMOKE = { radius: 3.8 };
/** Thorns lie hidden as a seed until their owner lets them out. arm: milliseconds before that works, near: from how close enemies notice the seed. */
export const SEED = { hp: 20, r: 0.28, h: 0.3, arm: 700, near: 5 };
/** cut: damage for each metre walked among them. */
export const THORNS = { radius: 5.4, dur: 7, cut: 10 };
/** People tied to a lance of ice. hold: milliseconds, tall: how far above or below it still reaches. */
export const LANCE = { hold: 2600, tall: 2.6, dmg: 20 };
/** freeze: milliseconds spent inside before the feet freeze to the ground, hold: for how long. seen: how long its owner still sees whoever was inside. */
export const BLIZZARD = { radius: 11, dps: 14, freeze: 2000, hold: 1200, seen: 600 };
export const DRUM = { hp: 160, radius: 7, r: 0.4, h: 0.9 };
/** Waves that pass through walls. half: half their width, tall: how far above or below they still reach, dark and stun: milliseconds. */
export const GLOOM = { speed: 22, reach: 30, half: 2.6, tall: 3.5, dark: 2200 };
/** near and far: how far it goes after a tap and after a full hold. */
export const QUAKE = { delay: 550, speed: 48, near: 9, far: 34, half: 2.7, tall: 3.5, stun: 2500, dmg: 15 };
/** every: milliseconds between two streams, rate: health per second for others, self: share the healer gets, least: share of the wait even a short use costs. */
export const MEND = { every: 250, rate: 36, self: 0.6, least: 0.25 };
/** every: milliseconds between two pulses, seen: how long whoever moved stays visible. */
export const ECHO = { every: 900, seen: 1000 };
export const BUG = { hp: 90, speed: 7.2, r: 0.3, h: 0.5, radius: 3.2, dmg: 50, trigger: 1.5 };
/** high: how far above its start it may climb. marks: how often the dart gives its victim away, every and seen: milliseconds. */
export const OWL = { hp: 60, speed: 8.5, high: 5, range: 60, marks: 3, every: 1300, seen: 900, r: 0.3, h: 0.5 };
/** An electric disc that sticks where it lands. wind: milliseconds until it goes off, jam: how long skills stay locked. */
export const DISC = { hp: 25, wind: 1100, radius: 9, jam: 5000, r: 0.26, h: 0.4 };
export const DECOY = { hp: 1, speed: 5.4, dark: 2200, r: 0.35, h: 1.75 };
/** dur: seconds it stays. */
export const KEG = { hp: 30, radius: 5.5, dmg: 130, max: 2, dur: 45, r: 0.36, h: 0.95 };
/** pull: metres per second for each metre of distance to the magnet. */
export const MAGNET = { delay: 0.7, pull: 2.3, top: 14 };
/** Lightning that leaps from whoever Volt hits to enemies close by. */
export const ARC = { reach: 9, share: 0.6, max: 2 };
/** Damage taken by someone whose weak spot the robot found. */
export const FRAIL = 1.25;
/** Mammoth's ultimate also takes some of the damage meant for teammates close by. */
export const COVER = { radius: 8, k: 0.65 };
/** Health left to someone the lotus saved. */
export const WARD_HP = 45;
/** Rocks burst out of the ground. In the ultimate they tear it open all the way from Mammoth's feet, one patch every `gap` metres. */
export const SLAM = { delay: 550, radius: 5, tall: 3, dmg: 60, gap: 4.5, run: 90 };
/** Falcon's hawk flies to wherever its owner looks. sight: how far it finds enemies, every and seen: milliseconds. radius, dmg, caught: what its dive does, and for how long whoever it reached stays in sight. */
export const HAWK = { hp: 45, speed: 16, dive: 34, high: 2.4, reach: 55, sight: 17, every: 300, seen: 1000, radius: 4.5, dmg: 40, caught: 2500, r: 0.35, h: 0.5 };
/** A blossom in which nobody of the own side stays down. heal: health per second. */
export const SANCTUM = { radius: 8, heal: 18, protect: 1200 };
/** The mountain a rocket leaves. every: milliseconds between two burning rocks, near and far: where they land. */
export const VOLCANO = { dur: 5, every: 260, near: 3, far: 11, hunt: 15 };
/** Darkness that Shade leaves behind on coming back. edge: how much harder the first shot then hits, hold: milliseconds it stays that way. */
export const VEIL = { radius: 13, dark: 2500, edge: 1.5, hold: 3000 };
/** The three beats of Tempo's ultimate, each reaching further and hitting harder: radius, daze in milliseconds, push. */
export const BEATS = { every: 1200, list: [[14, 700, 6], [20, 1100, 8], [27, 1800, 10]] };
/** How far Strix sees people through walls during the ultimate, and for how long each look lasts. */
export const XRAY = { reach: 60, every: 400, seen: 650 };
/** Milliseconds each kill adds to the lightning, up to `most` left. */
export const SURGE = { kill: 3000, most: 9000 };
export const LOCK = { hp: 260, radius: 20, delay: 3.5, dur: 5, r: 0.45, h: 1.3 };
/** lock: milliseconds before the impact at which a missile stops following whoever it chases. */
export const STRIKE = { delay: 1000, count: 3, gap: 320, lock: 650, spread: 2.4, radius: 4.2, dmg: 75 };
/** Patches of fire a rocket leaves around its mountain. */
export const BLAZE = { patches: 3, out: 4.2 };
/** Bullet-stopping objects that can be shot to pieces: half width and height of each. */
export const TARGETS = { turret: TURRET, drum: DRUM, bug: BUG, lock: LOCK, owl: OWL, decoy: DECOY, keg: KEG, disc: DISC, seed: SEED, hawk: HAWK };

/**
 * What each explosion does to enemies who live through it, so that no two agents' blasts feel the same.
 * slow, burn, frail: milliseconds. push and lift: metres per second. Plain grenades, which everyone carries, only hurt.
 */
export const AFTERMATH = {
  bolt: { slow: 1200 }, keg: { burn: 3000 }, rocket: { burn: 3000, push: 7, lift: 5 }, strike: { push: 1.5, lift: 8 }, swoop: { push: 1.5, lift: 8 }, ember: { burn: 1500 }, bug: { frail: 3500 }, drill: { burn: 1500 },
};
export const BURN = { dps: 8, every: 500 };

/**
 * How skills of one kit feed each other; the rules are in server/combo.js. charged, cold, reel, loft, burn, ward: milliseconds a state lasts.
 * slam, sky: damage multipliers. guard, leech: milliseconds of waiting saved per point of damage. pound, wing: milliseconds between two slams of Mammoth and two flights of Falcon in their ultimates. warm: health per second. freeze: milliseconds a lance holds somebody cold.
 */
export const COMBO = {
  charged: 4000, cold: 1500, reel: 2500, loft: 1100, burn: 1200, ward: 3000,
  slam: 2, stun: 1500, sky: 1.25, guard: 25, leech: 100, pound: 3500, wing: 2500, warm: 12, spark: 1.6,
  freeze: 1500, sight: 30, reach: 1.4,
};

/** Weapons an ultimate puts in the hands in place of the gun. */
export const CONJURED = { feather: 'blade', storm: 'beam' };

/** What a running skill does to whoever has it. */
export const BUFFS = {
  adrenaline: { speed: 1.3, slide: 1.35 },
  storm: { speed: 1.12 },
  phase: { speed: 1.1 },
  heal: { speed: 0.85 },
  pierce: { rate: 1.5 },
  bulwark: { speed: 1.08 },
  drum: { rate: 1.15, reload: 0.75 },
  warcry: { speed: 1.2, rate: 1.2, reload: 0.7 },
};
/** Combined value of one stat over a set of buff ids. */
export function boost(ids, stat) {
  let k = 1;
  for (const id of ids) k *= BUFFS[id]?.[stat] ?? 1;
  return k;
}

/** Milliseconds of waiting a skill can have left and still be usable, thanks to charges kept in store. */
export const spare = (s) => s.cd * 1000 * ((s.charges ?? 1) - 1);
/** How many uses are in store. ready: when all of them are back. */
export const stock = (s, ready, now) => (s.charges ?? 1) - Math.ceil(Math.max(0, ready - now) / (s.cd * 1000));

/** The ultimate is ready at 100 percent. second: what it gains by itself while alive. beat: what a kill of a Tempo gives the whole team. */
export const ULT = { full: 100, second: 100 / 120, kill: 15, orb: 25, beat: 5 };
/** Orbs that charge the ultimate of whoever stays within `radius` for `hold` milliseconds. first, every: when one appears, and comes back. */
export const ORB = { radius: 1.8, hold: 2000, first: 15000, every: 40000 };

/**
 * Each skill has a job no other skill does. dur and cd in seconds; a skill with ult is an ultimate, which has to be charged instead.
 * again: what a second press does while the first one is still out. charges: how many can be kept. shots: what it loads the hands with.
 * aim, hold: the key takes the skill in hand and the left mouse button uses it. aim: it shows where it will go until then.
 * hold: the button is held down, to gather strength for this many seconds or, with 0, for as long as the skill should run. reach: metres; things that fly have theirs in PROJ.
 */
const S = {
  adrenaline: { name: 'Siêu dẫn', desc: 'Chạy rất nhanh, trượt xa hơn.', cd: 18, dur: 7 },
  bolt: { name: 'Lôi xà', desc: 'Tia sét nảy một lần, làm chậm và nhiễm điện.', cd: 12, dur: 0, aim: true },
  flash: { name: 'Bạch lôi', desc: 'Làm loá và nhiễm điện địch nhìn về phía bom.', cd: 16, dur: 0, aim: true },
  storm: { name: 'Vạn lôi tề phát', desc: 'Phóng luồng sét liên tục, chạy vẫn trúng. Hạ địch: +3s.', ult: true, dur: 9 },
  owl: { name: 'Dạ điểu', desc: 'Tự lái cú bay đi trinh sát, bắn phi tiêu đánh dấu.', cd: 26, dur: 8, again: 'Quay về' },
  wire: { name: 'Địa võng', desc: 'Giăng dây giữ chân, làm lộ kẻ vấp phải. Tối đa 2.', cd: 14, dur: 60, aim: true, reach: 14 },
  grapple: { name: 'Phi trảo', desc: 'Kéo mình tới điểm ngắm, lên được mái nhà.', cd: 12, dur: 1.4, reach: 24, speed: 20 },
  pierce: { name: 'Đạn xuyên sơn', desc: 'Nhìn thấy địch sau tường, 3 phát bắn xuyên tất cả.', ult: true, dur: 15, shots: 3 },
  heal: { name: 'Nhựa sống', desc: 'Giữ chuột trái: truyền máu cho đồng đội nhìn thấy.', cd: 20, dur: 3, radius: 14, hold: 0, again: 'Thả để dừng' },
  ward: { name: 'Sen hộ mệnh', desc: 'Che chở đồng đội đang ngắm, cứu khỏi một lần gục.', cd: 26, dur: 5, reach: 25 },
  thorns: { name: 'Mầm gai', desc: 'Gieo gai ẩn, bấm lại để bung. Địch cử động mới đau.', cd: 20, dur: 0, aim: true, again: 'Bung gai' },
  revive: { name: 'Luân hồi', desc: 'Nở toà sen 8 giây, đồng đội gục trong đó đứng dậy ngay.', ult: true, dur: 8, aim: true, reach: 24 },
  shield: { name: 'Trường thành', desc: 'Khiên chặn đạn địch, đội mình bắn xuyên được.', cd: 24, dur: 8 },
  slam: { name: 'Lở núi', desc: 'Đất trồi lên ở điểm ngắm, hất tung địch lên không.', cd: 15, dur: 0, aim: true, reach: 28 },
  magnet: { name: 'Bẫy từ trường', desc: 'Ném nam châm, hút địch xung quanh về một chỗ.', cd: 18, dur: 0, aim: true },
  bulwark: { name: 'Chiến tượng', desc: '200 giáp, đỡ đạn cho đội. Lở núi xé đất cả một đường.', ult: true, dur: 10, armor: 200 },
  gloom: { name: 'Dạ triều', desc: 'Sóng xuyên tường, kẻ trúng chỉ còn thấy vài mét.', cd: 16, dur: 0 },
  dash: { name: 'Ám bộ', desc: 'Lao nhanh theo hướng di chuyển.', cd: 7, dur: 0.22, speed: 24 },
  decoy: { name: 'Thế thân', desc: 'Thả phân thân chạy thẳng, ai bắn nó bị tối mắt.', cd: 14, dur: 6, again: 'Đổi chỗ' },
  phase: { name: 'Vô ảnh vô hình', desc: 'Vô hình, bất khả xâm phạm. Hiện ra làm địch tối mắt.', ult: true, dur: 6, again: 'Hiện hình' },
  turret: { name: 'Vệ binh thép', desc: 'Đặt ụ súng tự bắn địch.', cd: 30, dur: 12, aim: true, reach: 14 },
  disc: { name: 'Ngắt mạch', desc: 'Ném đĩa bám tường, phát xung khoá kỹ năng địch.', cd: 24, dur: 0, aim: true },
  bug: { name: 'Bọ truy sát', desc: 'Robot tự tìm địch rồi nổ, địch dính đòn đau hơn 25%.', cd: 20, dur: 10 },
  lockdown: { name: 'Giới nghiêm', desc: 'Khoá súng và kỹ năng, làm chậm địch, tắt mọi máy móc.', ult: true, dur: 3.5, aim: true, reach: 14 },
  molotov: { name: 'Biển lửa', desc: 'Ném bom tạo vùng lửa.', cd: 18, dur: 5, aim: true },
  keg: { name: 'Hoả dược', desc: 'Ném thùng thuốc. Trúng đạn hoặc gặp lửa là phát nổ.', cd: 20, dur: 45, aim: true },
  drill: { name: 'Rồng lửa', desc: 'Khoan thủng tường, phụt lửa 3 lần ở phía bên kia.', cd: 22, dur: 0 },
  rocket: { name: 'Hoả diệm sơn', desc: 'Tên lửa cực mạnh, mọc thành núi lửa phun đá cháy.', ult: true, dur: 0, aim: true },
  jet: { name: 'Tung cánh', desc: 'Bật vọt lên cao. Bấm lại để lao theo hướng ngắm.', cd: 9, dur: 0.42, speed: 14, again: 'Lao tới', reach: 13 },
  strike: { name: 'Ưng kích', desc: '3 tên lửa đuổi theo địch bị lộ, hất tung kẻ trúng đòn.', cd: 20, dur: 0, aim: true, reach: 60 },
  hawk: { name: 'Thần ưng', desc: 'Chim ưng bay theo tâm ngắm tìm địch, bấm lại: bổ nhào.', cd: 22, dur: 6, again: 'Bổ nhào' },
  feather: { name: 'Vũ điệu phi đao', desc: '5 dao, hạ địch có lại dao và Tung cánh. Phải: ném hết.', ult: true, dur: 15, shots: 5 },
  cloud: { name: 'Màn sương', desc: 'Thả sương che tầm nhìn từ xa. Giữ được 2 lượt.', cd: 17, dur: 14, aim: true, reach: 55, charges: 2 },
  lance: { name: 'Xiềng băng', desc: 'Thương cắm xuống trói chân địch quanh nó.', cd: 20, dur: 0, aim: true, again: 'Cắm xuống' },
  drift: { name: 'Hoá sương', desc: 'Tan thành sương, hiện ra trong màn sương đang ngắm.', cd: 16, dur: 0, reach: 45 },
  blizzard: { name: 'Mùa đông bất tận', desc: 'Bão tuyết che kín tầm nhìn, chỉ mình bạn thấy địch.', ult: true, dur: 10, aim: true, reach: 55 },
  drum: { name: 'Nhịp Đông Sơn', desc: 'Đồng đội ở gần trống bắn và nạp đạn nhanh hơn.', cd: 24, dur: 12, aim: true, reach: 14 },
  quake: { name: 'Chấn hồn', desc: 'Giữ chuột trái để sóng đi xa, thả ra làm choáng địch.', cd: 20, dur: 0, hold: 1 },
  echo: { name: 'Hồi âm', desc: 'Nghe ra địch đang di chuyển sau tường.', cd: 20, dur: 3.6, radius: 24 },
  warcry: { name: 'Hịch xung trận', desc: 'Cả đội mạnh lên, 3 hồi trống xuyên tường choáng địch.', ult: true, dur: 10, armor: 50 },
};
/** Ordered like the keys C, Q, E and X: the third skill is the one an agent is known for. */
const kit = (...ids) => ids.map((id) => ({ id, cd: 0, ...S[id] }));

/** One of each makes a full squad. */
export const ROLES = {
  assault: { name: 'Đột kích', desc: 'Mở giao tranh, chiếm vị trí.' },
  scout: { name: 'Trinh sát', desc: 'Tìm địch, bắn xa.' },
  guard: { name: 'Chốt chặn', desc: 'Giữ khu vực, khoá lối đi.' },
  control: { name: 'Kiểm soát', desc: 'Chia cắt tầm nhìn, địa hình.' },
  support: { name: 'Hỗ trợ', desc: 'Hồi máu, tiếp sức cho đội.' },
};

/** hard: 1 easy to 3 demanding. combo: how the kit works together, with the skills in the order to use them. */
export const AGENTS = {
  loi: {
    name: 'Volt', role: 'assault', line: 'Xông lên trước, tính sau. Hạ được ai là hồi sức luôn từ người đó.',
    combo: { name: 'Sét đánh ngang tai', steps: ['flash', 'bolt', 'adrenaline'], desc: 'Bắn kẻ đang nhiễm điện thì sét lan sang người bên cạnh. Hạ được họ thì có lại Siêu dẫn ngay để lao tới người tiếp theo.' }, hard: 1,
    hp: 150, speed: 4.9, weapons: ['ar', 'pistol'], color: 0xe0702c, skills: kit('flash', 'bolt', 'adrenaline', 'storm'),
    passive: { id: 'rush', name: 'Hấp điện', desc: 'Hồi 50 máu mỗi khi hạ địch.' },
  },
  bong: {
    name: 'Shade', role: 'assault', line: 'Không tiếng bước chân, không tín hiệu radar, không báo trước.',
    combo: { name: 'Hư hư thực thực', steps: ['gloom', 'decoy', 'decoy', 'dash'], desc: 'Dùng Thế thân lần nữa để đổi chỗ với nó. Hạ kẻ đang tối mắt thì có lại Ám bộ ngay.' }, hard: 3,
    hp: 165, speed: 5.3, weapons: ['shotgun', 'pistol'], color: 0x8a5bd6, skills: kit('decoy', 'gloom', 'dash', 'phase'),
    passive: { id: 'silent', name: 'Vô thanh', desc: 'Không phát tiếng bước chân, không hiện trên radar khi bắn.' },
  },
  cuvo: {
    name: 'Strix', role: 'scout', line: 'Một viên là đủ. Viên thứ hai chỉ để chắc ăn.',
    combo: { name: 'Săn đêm', steps: ['wire', 'owl', 'grapple'], desc: 'Địa võng giữ lưng, Dạ điểu đánh dấu phía trước. Hạ kẻ bị lộ hay bị giữ chân thì có lại Phi trảo để đổi chỗ nấp.' }, hard: 3,
    hp: 135, speed: 4.7, weapons: ['sniper', 'revolver'], color: 0x5f9a5e, skills: kit('wire', 'grapple', 'owl', 'pierce'),
    passive: { id: 'mark', name: 'Dấu máu', desc: 'Địch trúng đạn bị lộ vị trí cho cả đội 2,5 giây.' },
  },
  ung: {
    name: 'Falcon', role: 'scout', line: 'Đánh từ trên cao, và luôn mang theo cả bầu trời.',
    combo: { name: 'Bá chủ bầu trời', steps: ['hawk', 'strike', 'jet'], desc: 'Thần ưng tìm ra ai, Ưng kích đuổi theo người đó. Bắn kẻ bị hất tung đau hơn 25%, hạ địch lúc đang bay thì có lại Tung cánh.' }, hard: 2,
    hp: 145, speed: 4.9, weapons: ['dmr', 'revolver'], color: 0x3a80d0, skills: kit('strike', 'jet', 'hawk', 'feather'),
    passive: { id: 'steady', name: 'Cưỡi gió', desc: 'Bắn chính xác trên không, giữ Space để lượn xuống, rơi không mất máu.' },
  },
  voithep: {
    name: 'Mammoth', role: 'guard', line: 'Nặng gần hai tạ tính cả giáp. Chỗ anh ta đứng là chiến tuyến.',
    combo: { name: 'Gọng kìm', steps: ['shield', 'magnet', 'slam'], desc: 'Trường thành đỡ càng nhiều đạn, Lở núi hồi càng nhanh. Trúng kẻ vừa bị hút thì gấp đôi sát thương và làm choáng.' }, hard: 1,
    hp: 175, speed: 4.2, weapons: ['lmg', 'mpistol'], color: 0xb08a4a, skills: kit('shield', 'magnet', 'slam', 'bulwark'),
    passive: { id: 'plate', name: 'Da voi', desc: 'Giảm 40% sát thương từ mọi vụ nổ.' },
  },
  role: {
    name: 'Relay', role: 'guard', line: 'Thứ gì có mạch điện thì hoặc nghe lời ông, hoặc tắt ngúm.',
    combo: { name: 'Khoá mục tiêu', steps: ['disc', 'bug', 'turret'], desc: 'Ngắt mạch trúng địch thì có lại Bọ truy sát ngay. Kẻ dính bọ bị Vệ binh nhắm trước, từ xa hơn và bắn nhanh gấp đôi.' }, hard: 2,
    hp: 155, speed: 4.6, weapons: ['pdw', 'mpistol'], color: 0xe5b022, skills: kit('disc', 'bug', 'turret', 'lockdown'),
    passive: { id: 'quick', name: 'Tay thợ già', desc: 'Nạp đạn nhanh hơn 30%.' },
  },
  hoaho: {
    name: 'Blaze', role: 'control', line: 'Cửa khoá thì phá. Tường dày thì phá. Hỏi nhiều cũng phá.',
    combo: { name: 'Phản ứng dây chuyền', steps: ['keg', 'drill', 'molotov'], desc: 'Rồng lửa, lửa dưới đất và kẻ đang cháy đều kích nổ Hoả dược. Đứng trong lửa của mình thì được hồi máu.' }, hard: 2,
    hp: 150, speed: 4.5, weapons: ['br', 'pistol'], color: 0xcf3f28, skills: kit('keg', 'molotov', 'drill', 'rocket'),
    passive: { id: 'bandolier', name: 'Chơi với lửa', desc: 'Mang 2 lựu đạn và miễn nhiễm với lửa.' },
  },
  suong: {
    name: 'Mist', role: 'control', line: 'Cô không giấu mình trong sương. Sương đi theo cô.',
    combo: { name: 'Lạnh thấu xương', steps: ['cloud', 'lance', 'drift'], desc: 'Đứng trong sương sẽ bị lạnh và chậm. Xiềng băng trói kẻ đang lạnh thì đóng băng họ luôn. Hoá sương được cả vào bão tuyết.' }, hard: 2,
    hp: 150, speed: 4.8, weapons: ['carbine', 'pistol'], color: 0x79c4e6, skills: kit('drift', 'lance', 'cloud', 'blizzard'),
    passive: { id: 'cold', name: 'Máu lạnh', desc: 'Không bao giờ bị làm chậm.' },
  },
  sen: {
    name: 'Lotus', role: 'support', line: 'Kéo cả đội dậy giữa làn đạn, rồi bắn trả gấp đôi.',
    combo: { name: 'Vòng sinh tử', steps: ['thorns', 'heal', 'ward'], desc: 'Gai đâm địch càng nhiều, Nhựa sống hồi càng nhanh. Người được Luân hồi đứng dậy cùng Sen hộ mệnh.' }, hard: 1,
    hp: 150, speed: 5, weapons: ['smg', 'pistol'], color: 0x2fb3a4, skills: kit('ward', 'thorns', 'heal', 'revive'),
    passive: { id: 'regen', name: 'Bén rễ', desc: 'Tự hồi máu sớm và nhanh gấp đôi.' },
  },
  cong: {
    name: 'Tempo', role: 'support', line: 'Tiếng đầu gọi quân, tiếng thứ hai tiễn khách.',
    combo: { name: 'Ba hồi trống', steps: ['drum', 'echo', 'quake'], desc: 'Hồi âm tìm ra địch, Chấn hồn làm họ choáng, cả đội xông vào. Đứng cạnh trống thì Chấn hồn rộng hơn hẳn.' }, hard: 1,
    hp: 165, speed: 4.6, weapons: ['drumgun', 'pistol'], color: 0xd6588a, skills: kit('drum', 'quake', 'echo', 'warcry'),
    passive: { id: 'beat', name: 'Dồn nhịp', desc: 'Mỗi lần bạn hạ địch, cả đội được thêm 5% chiêu cuối.' },
  },
};

export const nadeCount = (agent) => (AGENTS[agent].passive.id === 'bandolier' ? 2 : 1);

// Bit flags carried in each player snapshot. CLOAK and everything from SLOW on are set by the server.
export const F = { MOVING: 1, CROUCH: 2, ADS: 4, CLOAK: 8, AIR: 16, SPRINT: 32, SLIDE: 64, SLOW: 128, BLIND: 256, POWER: 512, ARMOR: 1024, BURN: 2048, FRAIL: 4096, WARD: 8192, CHARGED: 16384, COLD: 32768, REEL: 65536, CONJURED: 131072, BOUND: 262144, AWAY: 524288, /** Gun at the left shoulder. Like the first seven, set by the player. */ LEFT: 1048576, /** Dazed or held fast, so that they can be finished off from any side. */ STUN: 2097152, /** On the way over something low. Set by the player. */ VAULT: 4194304 };

export const MOVE = { sprint: 1.38, crouch: 0.5, aimed: 0.6, slide: 9.2, slideTime: 0.65, jump: 7, grav: 20, slow: 0.5, glide: 2.4 };
/** Going over low things. min, max: how high they are above the feet; reach: from how far away; deep: up to how thick they are crossed at once, on thicker ones people end up on top; square: how head-on, 1 is straight; speed: across the top. */
export const MANTLE = { min: 0.47, max: 1.5, reach: 0.7, deep: 1.45, square: 0.6, speed: 6 };

/** What a fall does: nothing up to `safe` metres, then so much for every further metre. */
export const FALL = { safe: 3, per: 12 };
export const fallHurt = (drop, times = 1) => Math.round(Math.max(0, drop - FALL.safe) * FALL.per * times);

/** Damage multiplier by distance: full inside `range`, down to 50% at twice the range. */
export function falloff(w, dist) {
  if (dist <= w.range) return 1;
  return Math.max(0.5, 1 - 0.5 * (dist - w.range) / w.range);
}
