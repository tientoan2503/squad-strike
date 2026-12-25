// Game balance shared by the server and the client.

export const TICK_MS = 50;
export const RESPAWN_MS = 8000;
export const MATCH_MS = 10 * 60 * 1000;
export const END_MS = 14000;
export const PICK_MS = 45000;
export const LIMITS = { tdm: 40, squad: 50, ffa: 20 };
export const MAX_PLAYERS = 12;
/** Players per team when everyone takes a different role. */
export const SQUAD = 5;

export const PLAYER = { h: 1.75, hCrouch: 1.25, eye: 1.6, eyeCrouch: 1.1, r: 0.32, headR: 0.2 };
/** Share of a bullet's damage each part of the body takes. The head uses the multiplier of the weapon instead. */
export const PARTS = { head: 0, chest: 1, belly: 0.9, arm: 0.8, leg: 0.7 };
export const partDamage = (w, part) => w.dmg * (part === 'head' ? w.head : PARTS[part]);
export const REGEN = { delay: 5000, rate: 18, fastDelay: 2500, fastRate: 36 };

/**
 * dmg: per pellet. head: headshot multiplier. range: metres before falloff starts.
 * spread / ads: cone half-angle (radians) from the hip / aiming.
 * up / side: how far one shot throws the view (radians); climb: shots until the gun stops rising and starts to wander.
 * bolt: milliseconds spent working the bolt after a shot, during which the sight comes off the eye.
 */
export const WEAPONS = {
  ar: { name: 'KR-7 Diều Hâu', kind: 'Súng trường', dmg: 25, head: 1.7, rpm: 665, mag: 30, reload: 2.0, auto: true, pellets: 1, spread: 0.024, ads: 0.003, adsFov: 48, up: 0.0155, side: 0.007, climb: 8, range: 55 },
  smg: { name: 'V9 Ong Vàng', kind: 'Tiểu liên', dmg: 20, head: 1.5, rpm: 870, mag: 34, reload: 1.7, auto: true, pellets: 1, spread: 0.026, ads: 0.008, adsFov: 55, up: 0.0098, side: 0.0075, climb: 9, range: 28 },
  sniper: { name: 'LX-50 Trường Tiễn', kind: 'Bắn tỉa lên đạn tay', dmg: 155, head: 2, rpm: 44, mag: 5, reload: 3.0, auto: false, pellets: 1, spread: 0.075, ads: 0.0003, adsFov: 16, up: 0.075, side: 0.012, climb: 9, range: 220, scope: true, bolt: 1050 },
  lmg: { name: 'M90 Búa Tạ', kind: 'Súng máy', dmg: 23, head: 1.4, rpm: 690, mag: 90, reload: 4.0, auto: true, pellets: 1, spread: 0.034, ads: 0.0085, adsFov: 55, up: 0.0125, side: 0.0085, climb: 12, range: 50 },
  shotgun: { name: 'Q12 Phá Cửa', kind: 'Súng hoa cải', dmg: 18, head: 1.3, rpm: 78, mag: 7, reload: 2.4, auto: false, pellets: 9, spread: 0.06, ads: 0.042, adsFov: 60, up: 0.07, side: 0.014, climb: 9, range: 11 },
  pdw: { name: 'TZ-4 Mạch Vòng', kind: 'Súng tự vệ', dmg: 22, head: 1.5, rpm: 700, mag: 36, reload: 2.0, auto: true, pellets: 1, spread: 0.025, ads: 0.006, adsFov: 52, up: 0.0118, side: 0.006, climb: 9, range: 36 },
  br: { name: 'G58 Nanh Hổ', kind: 'Súng trường nặng', dmg: 37, head: 1.7, rpm: 390, mag: 20, reload: 2.3, auto: true, pellets: 1, spread: 0.032, ads: 0.005, adsFov: 45, up: 0.026, side: 0.011, climb: 6, range: 60 },
  dmr: { name: 'S21 Mắt Ưng', kind: 'Súng trường thiện xạ', dmg: 56, head: 2.0, rpm: 190, mag: 12, reload: 2.1, auto: false, pellets: 1, spread: 0.04, ads: 0.0012, adsFov: 28, up: 0.034, side: 0.009, climb: 6, range: 110, scope: true },
  pistol: { name: 'P45 Dự Phòng', kind: 'Súng lục', dmg: 30, head: 1.9, rpm: 360, mag: 12, reload: 1.3, auto: false, pellets: 1, spread: 0.02, ads: 0.005, adsFov: 58, up: 0.021, side: 0.007, climb: 6, range: 25 },
};

/** Thrown and fired projectiles. impact: goes off on first contact, otherwise after `fuse` seconds. */
export const PROJ = {
  nade: { speed: 17, up: 2.5, grav: 18, fuse: 2.2, impact: false, radius: 6.5, dmg: 180 },
  frag: { speed: 32, up: 1.5, grav: 12, fuse: 4, impact: true, radius: 4.5, dmg: 115 },
  rocket: { speed: 38, up: 0, grav: 0, fuse: 3, impact: true, radius: 5, dmg: 150 },
  shell: { speed: 34, up: 0, grav: 3, fuse: 3, impact: true, radius: 4.2, dmg: 85 },
  flash: { speed: 20, up: 1.5, grav: 12, fuse: 0.75, impact: false, radius: 30, dmg: 0 },
  daze: { speed: 24, up: 2, grav: 15, fuse: 3, impact: true, radius: 6.5, dmg: 25 },
  molotov: { speed: 18, up: 2.5, grav: 16, fuse: 4, impact: true, radius: 0, dmg: 0 },
  smoke: { speed: 18, up: 2.5, grav: 16, fuse: 4, impact: true, radius: 0, dmg: 0 },
  mire: { speed: 19, up: 2.5, grav: 16, fuse: 4, impact: true, radius: 0, dmg: 0 },
};

export const SHIELD = { w: 3.6, h: 2.5, t: 0.12, dist: 1.6 };
export const TURRET = { hp: 130, dmg: 8, every: 200, range: 18, r: 0.35, h: 1.1 };
export const MINE = { arm: 900, trigger: 2.3, radius: 3.6, dmg: 115, max: 2 };
export const FIRE = { radius: 3, dps: 40 };
export const SMOKE = { radius: 3.8 };
export const MIRE = { radius: 4.5, dps: 10 };
export const BLIZZARD = { radius: 9, dps: 16 };
export const WALL = { w: 5, h: 2.6, t: 0.5, hp: { steel: 700, ice: 380 }, reach: 9 };
export const DRUM = { hp: 160, radius: 5.5, rate: 22, r: 0.4, h: 0.9 };
export const BUG = { hp: 90, speed: 7.2, r: 0.3, h: 0.5, radius: 3.2, dmg: 70, trigger: 1.5 };
export const LOCK = { hp: 260, radius: 20, delay: 3.5, dur: 5, r: 0.45, h: 1.3 };
export const FEATHER = { count: 5, dmg: 55, reach: 48, speed: 42 };
export const STRIKE = { delay: 1500, count: 6, gap: 220, spread: 4.5, radius: 4.2, dmg: 100, reach: 70 };
/** Bullet-stopping objects that can be shot to pieces: half width and height of each. */
export const TARGETS = { turret: TURRET, drum: DRUM, bug: BUG, lock: LOCK };

/** What a running skill does to whoever has it. */
export const BUFFS = {
  adrenaline: { speed: 1.3, rate: 1.25, reload: 0.65 },
  storm: { speed: 1.18, rate: 1.35, reload: 0.5, free: true },
  warcry: { speed: 1.18, rate: 1.25, reload: 0.7 },
  pierce: { rate: 1.8, reload: 0.6 },
  bulwark: { speed: 1.08, firm: true },
  cloak: {},
};
/** Combined value of one stat over a set of buff ids. */
export function boost(ids, stat) {
  let k = 1;
  for (const id of ids) k *= BUFFS[id]?.[stat] ?? 1;
  return k;
}

/** Ultimate charge out of 100. */
export const ULT = { second: 0.55, damage: 0.1, kill: 9, assist: 5 };
const ULT_COST = 100;

/** dur in seconds, cd in seconds. A skill without cd is an ultimate and runs on charge. */
const S = {
  adrenaline: { name: 'Adrenaline', desc: 'Chạy, bắn và nạp đạn nhanh hơn trong 6 giây.', cd: 18, dur: 6 },
  frag: { name: 'Đạn phóng', desc: 'Bắn quả đạn nổ ngay khi chạm mục tiêu.', cd: 14, dur: 0 },
  flash: { name: 'Chớp loá', desc: 'Ném bom chớp. Địch đang nhìn về phía nó bị loá trắng tối đa 2,4 giây.', cd: 16, dur: 0 },
  storm: { name: 'Cuồng lôi', desc: 'Trong 9 giây bắn nhanh hơn 35%, không tốn đạn, và mỗi lần hạ địch hồi đầy máu.', dur: 9 },
  scan: { name: 'Quét radar', desc: 'Cả đội thấy mọi kẻ địch xuyên tường trong 5 giây.', cd: 28, dur: 5 },
  mine: { name: 'Mìn cảm biến', desc: 'Đặt mìn nổ khi địch lại gần. Tối đa 2 quả cùng lúc.', cd: 12, dur: 60 },
  grapple: { name: 'Móc kéo', desc: 'Bắn móc tới điểm đang ngắm trong 24 m rồi kéo mình tới đó. Lên được mái nhà.', cd: 14, dur: 1.4, reach: 24, speed: 20 },
  pierce: { name: 'Xuyên phá', desc: 'Trong 10 giây thấy địch xuyên tường và đạn bắn xuyên qua mọi vật cản.', dur: 10 },
  heal: { name: 'Cứu thương', desc: 'Hồi ngay 80 máu cho bạn và đồng đội trong bán kính 8 m.', cd: 18, dur: 1, radius: 8, amount: 80 },
  smoke: { name: 'Màn khói', desc: 'Ném lựu đạn khói che tầm nhìn trong 10 giây.', cd: 16, dur: 10 },
  mire: { name: 'Đầm lầy', desc: 'Ném túi bùn tạo vũng lầy 8 giây. Địch lội vào bị chậm còn một nửa và mất máu dần.', cd: 18, dur: 8 },
  revive: { name: 'Gọi hồn', desc: 'Hồi sinh ngay mọi đồng đội đã gục tại chỗ bạn đứng và hồi đầy máu cả đội. Khi hỗn chiến: đầy máu và thêm 100 giáp.', dur: 1 },
  shield: { name: 'Khiên năng lượng', desc: 'Dựng khiên chặn đạn địch 8 giây. Đồng đội bắn xuyên được.', cd: 22, dur: 8 },
  slam: { name: 'Giậm đất', desc: 'Hất tung và gây sát thương mọi kẻ địch trong 5 m.', cd: 15, dur: 0, radius: 5, dmg: 70 },
  bastion: { name: 'Tường thép', desc: 'Dựng bức tường thép rộng 5 m trong 18 giây. Chặn cả đạn lẫn người, bắn đủ nhiều thì vỡ.', cd: 24, dur: 18, wall: 'steel' },
  bulwark: { name: 'Thành đồng', desc: 'Nhận 220 giáp trong 12 giây, miễn nhiễm loá, choáng, làm chậm và hất tung.', dur: 12, armor: 220 },
  cloak: { name: 'Tàng hình', desc: 'Gần như vô hình trong 6 giây. Nổ súng sẽ lộ diện.', cd: 20, dur: 6 },
  dash: { name: 'Lướt', desc: 'Lao nhanh theo hướng đang di chuyển.', cd: 6, dur: 0.22, speed: 24 },
  blink: { name: 'Dịch bóng', desc: 'Biến mất và hiện ra ở điểm đang ngắm, xa tối đa 15 m.', cd: 16, dur: 0, reach: 15 },
  dark: { name: 'Màn đêm', desc: 'Mọi kẻ địch chỉ còn nhìn được vài mét quanh mình trong 7 giây, bạn được tàng hình 3 giây.', dur: 7 },
  turret: { name: 'Ụ súng', desc: 'Đặt ụ súng tự bắn kẻ địch trong tầm 18 m, kéo dài 12 giây. Khá mỏng, dễ bị phá.', cd: 30, dur: 12 },
  emp: { name: 'Xung điện', desc: 'Phá khiên, ụ súng, mìn, tàng hình và khoá kỹ năng địch 5 giây.', cd: 22, dur: 5, radius: 12 },
  bug: { name: 'Bọ săn', desc: 'Thả robot tự chạy tìm địch gần nhất, tới nơi thì nổ và làm chậm. Bắn hỏng được.', cd: 20, dur: 10 },
  lockdown: { name: 'Khoá vùng', desc: 'Đặt máy phát. Sau 3,5 giây mọi kẻ địch trong 20 m không bắn được suốt 5 giây. Địch có thể phá máy trước.', dur: 3.5 },
  molotov: { name: 'Bom cháy', desc: 'Ném bom tạo vùng lửa thiêu đốt trong 6 giây.', cd: 15, dur: 6 },
  rocket: { name: 'Tên lửa', desc: 'Phóng tên lửa bay thẳng, sức công phá lớn.', cd: 24, dur: 0 },
  firewall: { name: 'Tường lửa', desc: 'Quét một dải lửa dài 13 m về phía trước, cháy trong 6 giây.', cd: 22, dur: 6 },
  barrage: { name: 'Mưa lửa', desc: 'Bắn liền 8 quả đạn nổ theo hướng ngắm trong 2 giây.', dur: 2, count: 8, gap: 230 },
  jet: { name: 'Phản lực', desc: 'Bật cao rồi lượn chậm xuống.', cd: 10, dur: 1.6, speed: 11.5 },
  strike: { name: 'Không kích', desc: 'Gọi loạt pháo xuống điểm đang ngắm sau 1,5 giây.', cd: 30, dur: 0 },
  gust: { name: 'Gió giật', desc: 'Thổi bay kẻ địch trong 11 m trước mặt và xua tan khói.', cd: 14, dur: 0, radius: 11, dmg: 20 },
  feather: { name: 'Phi vũ', desc: 'Phóng 5 lưỡi dao tự tìm những kẻ địch trước mặt trong 48 m, mỗi lưỡi 55 sát thương.', dur: 0 },
  cloud: { name: 'Mây mù', desc: 'Thả đám mây che tầm nhìn 11 giây tại điểm đang ngắm, xa tới 55 m.', cd: 13, dur: 11, reach: 55 },
  icewall: { name: 'Vách băng', desc: 'Dựng vách băng rộng 5 m trong 14 giây để chặn lối.', cd: 22, dur: 14, wall: 'ice' },
  fogline: { name: 'Dải sương', desc: 'Kéo một dải sương dài 16 m che cho cả đội băng qua trong 9 giây.', cd: 24, dur: 9 },
  blizzard: { name: 'Bão tuyết', desc: 'Gọi bão tuyết bán kính 9 m tại điểm đang ngắm trong 9 giây. Địch bên trong bị chậm và mất máu.', dur: 9, reach: 55 },
  drum: { name: 'Trống đồng', desc: 'Đặt trống hồi 22 máu mỗi giây cho đồng đội trong 5,5 m, kéo dài 10 giây. Có thể bị phá.', cd: 24, dur: 10 },
  aegis: { name: 'Giáp âm', desc: 'Bọc 60 giáp cho bạn và đồng đội trong 14 m, giữ được 10 giây.', cd: 20, dur: 10, radius: 14, armor: 60 },
  daze: { name: 'Dư chấn', desc: 'Ném quả cầu âm làm địch trong 6,5 m choáng và chậm 3 giây.', cd: 17, dur: 3 },
  warcry: { name: 'Trống trận', desc: 'Cả đội chạy nhanh hơn 18% và bắn nhanh hơn 25% trong 10 giây.', dur: 10 },
};
const kit = (...ids) => ids.map((id) => ({ id, ...S[id], ...(S[id].cd ? {} : { ult: ULT_COST, cd: 0 }) }));

/** One of each makes a full squad. */
export const ROLES = {
  assault: { name: 'Đột kích', desc: 'Mở giao tranh, chiếm vị trí trước, đổi mạng có lời.' },
  scout: { name: 'Trinh sát', desc: 'Tìm ra địch, bắn xa, báo cho đội biết đường.' },
  guard: { name: 'Chốt chặn', desc: 'Giữ khu vực, khoá lối đi, che cho đồng đội.' },
  control: { name: 'Kiểm soát', desc: 'Chia cắt tầm nhìn và địa hình bằng khói, lửa, băng.' },
  support: { name: 'Hỗ trợ', desc: 'Hồi máu, bọc giáp, kéo đồng đội trở lại trận.' },
};

/** hard: 1 easy to 3 demanding. tip: how to play them. */
export const AGENTS = {
  loi: {
    name: 'Lôi', role: 'assault', line: 'Xông lên trước, tính sau. Hạ được ai là hồi sức luôn từ người đó.',
    tip: 'Ném chớp qua góc tường rồi lao vào khi địch còn loá. Hạ được một người là đủ sức đánh người kế tiếp.', hard: 1,
    hp: 150, speed: 5.4, weapons: ['ar', 'pistol'], color: 0xe0702c, skills: kit('frag', 'adrenaline', 'flash', 'storm'),
    passive: { id: 'rush', name: 'Hăng máu', desc: 'Hồi 40 máu mỗi khi hạ địch.' },
  },
  bong: {
    name: 'Bóng', role: 'assault', line: 'Không tiếng bước chân, không tín hiệu radar, không báo trước.',
    tip: 'Đi vòng ra sau lưng, bắn sát người rồi lướt đi ngay. Đấu tay đôi ở xa là thua.', hard: 3,
    hp: 150, speed: 5.9, weapons: ['shotgun', 'pistol'], color: 0x8a5bd6, skills: kit('dash', 'cloak', 'blink', 'dark'),
    passive: { id: 'silent', name: 'Vô thanh', desc: 'Không phát tiếng bước chân, không hiện trên radar khi bắn.' },
  },
  cuvo: {
    name: 'Cú Vọ', role: 'scout', line: 'Một viên là đủ. Viên thứ hai chỉ để chắc ăn.',
    tip: 'Dùng móc kéo lên chỗ cao, bắn một phát rồi đổi vị trí trong lúc lên đạn. Cất súng lục sẵn cho lúc bị áp sát.', hard: 3,
    hp: 135, speed: 5.2, weapons: ['sniper', 'pistol'], color: 0x5f9a5e, skills: kit('mine', 'scan', 'grapple', 'pierce'),
    passive: { id: 'mark', name: 'Đánh dấu', desc: 'Địch trúng đạn bị lộ vị trí cho cả đội 2,5 giây.' },
  },
  ung: {
    name: 'Ưng', role: 'scout', line: 'Đánh từ trên cao, và luôn mang theo cả bầu trời.',
    tip: 'Bật phản lực để nhìn qua vật che, gọi pháo ép địch rời chỗ nấp rồi bắn khi họ chạy ra.', hard: 2,
    hp: 140, speed: 5.4, weapons: ['dmr', 'pistol'], color: 0x3a80d0, skills: kit('jet', 'strike', 'gust', 'feather'),
    passive: { id: 'steady', name: 'Vững tay', desc: 'Bắn chính xác cả khi đang trên không.' },
  },
  voithep: {
    name: 'Voi Thép', role: 'guard', line: 'Nặng gần hai tạ tính cả giáp. Chỗ anh ta đứng là chiến tuyến.',
    tip: 'Đi đầu, dựng khiên cho đồng đội bắn từ phía sau. Tường thép dùng để chặn đường rút của địch.', hard: 1,
    hp: 195, speed: 4.7, weapons: ['lmg', 'pistol'], color: 0xb08a4a, skills: kit('shield', 'slam', 'bastion', 'bulwark'),
    passive: { id: 'plate', name: 'Giáp chống nổ', desc: 'Giảm 40% sát thương từ mọi vụ nổ.' },
  },
  role: {
    name: 'Rơ Le', role: 'guard', line: 'Thứ gì có mạch điện thì hoặc nghe lời ông, hoặc tắt ngúm.',
    tip: 'Đặt ụ súng ở góc địch phải quay lưng lại mới bắn được. Thả bọ trước khi vào phòng kín.', hard: 2,
    hp: 155, speed: 5.1, weapons: ['pdw', 'pistol'], color: 0xe5b022, skills: kit('turret', 'emp', 'bug', 'lockdown'),
    passive: { id: 'quick', name: 'Tay nghề', desc: 'Nạp đạn nhanh hơn 30%.' },
  },
  hoaho: {
    name: 'Hoả Hổ', role: 'control', line: 'Cửa khoá thì phá. Tường dày thì phá. Hỏi nhiều cũng phá.',
    tip: 'Đốt chỗ địch đang nấp để ép họ ra chỗ trống. Lửa không làm đau bạn, cứ đứng trong đó mà bắn.', hard: 2,
    hp: 165, speed: 4.95, weapons: ['br', 'pistol'], color: 0xcf3f28, skills: kit('molotov', 'rocket', 'firewall', 'barrage'),
    passive: { id: 'bandolier', name: 'Đai lựu đạn', desc: 'Mang 4 lựu đạn và miễn nhiễm với lửa.' },
  },
  suong: {
    name: 'Sương', role: 'control', line: 'Cô không giấu mình trong sương. Sương đi theo cô.',
    tip: 'Che mây lên góc bắn tỉa của địch trước khi đội băng qua. Vách băng còn dùng để cứu đồng đội đang bị đuổi.', hard: 2,
    hp: 150, speed: 5.3, weapons: ['ar', 'pistol'], color: 0x79c4e6, skills: kit('cloud', 'icewall', 'fogline', 'blizzard'),
    passive: { id: 'cold', name: 'Quen giá rét', desc: 'Không bao giờ bị làm chậm.' },
  },
  sen: {
    name: 'Sen', role: 'support', line: 'Kéo cả đội dậy giữa làn đạn, rồi bắn trả gấp đôi.',
    tip: 'Đi sau người đột kích vài mét để kịp hồi máu. Giữ Gọi hồn tới khi có ít nhất hai người gục.', hard: 1,
    hp: 150, speed: 5.5, weapons: ['smg', 'pistol'], color: 0x2fb3a4, skills: kit('heal', 'smoke', 'mire', 'revive'),
    passive: { id: 'regen', name: 'Hồi phục nhanh', desc: 'Tự hồi máu sớm và nhanh gấp đôi.' },
  },
  cong: {
    name: 'Cồng', role: 'support', line: 'Tiếng đầu gọi quân, tiếng thứ hai tiễn khách.',
    tip: 'Đặt trống ở nơi đội định giữ, bọc giáp ngay trước lúc xông lên. Trống trận mạnh nhất khi cả đội đứng gần nhau.', hard: 1,
    hp: 165, speed: 5.1, weapons: ['pdw', 'pistol'], color: 0xd6588a, skills: kit('drum', 'aegis', 'daze', 'warcry'),
    passive: { id: 'beat', name: 'Giữ nhịp', desc: 'Mỗi lần bạn hạ địch, cả đội được nạp thêm 6% chiêu cuối.' },
  },
};

export const nadeCount = (agent) => (AGENTS[agent].passive.id === 'bandolier' ? 4 : 2);

// Bit flags carried in each player snapshot. CLOAK and everything from SLOW on are set by the server.
export const F = { MOVING: 1, CROUCH: 2, ADS: 4, CLOAK: 8, AIR: 16, SPRINT: 32, SLIDE: 64, SLOW: 128, BLIND: 256, POWER: 512, ARMOR: 1024 };

export const MOVE = { sprint: 1.38, crouch: 0.5, ads: 0.6, slide: 9.2, slideTime: 0.65, jump: 7, grav: 20, slow: 0.5 };

/** Damage multiplier by distance: full inside `range`, down to 50% at twice the range. */
export function falloff(w, dist) {
  if (dist <= w.range) return 1;
  return Math.max(0.5, 1 - 0.5 * (dist - w.range) / w.range);
}
