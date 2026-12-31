// Meowchanic, on trial: a cat who drives a robot called Tuna Can, and fights on without it. One character with the same facts as those in AGENTS of shared/config.js, but nobody can choose it in the game.
// What it does is played in dev/robot.ts (/?try=robot); the numbers are where that page takes them from.
import { HP } from './cathit.js';
import { KIT } from './robotkit.js';
import { AGENTS, ROLES } from '../shared/config.js';

const DESC = {
  vent: 'Nén hơi nổ tung quanh robot, hất địch văng ra và hạ bớt nhiệt cho súng.',
  wall: 'Dựng khiên trước mặt, đỡ 250 sát thương từ phía trước.',
  hook: 'Phóng móc kéo địch lại gần và làm chậm họ.',
  rain: 'Tám quả rocket dội xuống thành hàng, để lại lửa trên đất.',
};
const skill = (id) => ({ id, name: KIT[id].name, desc: DESC[id], cd: KIT[id].cd, dur: KIT[id].dur ?? 0, key: KIT[id].key.slice(3) });
export const MEOWCHANIC = {
  name: 'Meowchanic', robot: 'Tuna Can', role: 'guard', line: 'Máy hỏng thì sửa. Sửa không được thì cầm cờ lê ra nói chuyện.',
  combo: { name: 'Lò rèn', steps: ['hook', 'rain', 'vent'], desc: 'Đoạt Hồn làm địch chậm lại nên khó chạy khỏi Hỏa Vũ. Súng sắp quá nhiệt thì Bộc Phá vừa đẩy họ ra vừa làm nguội nòng.' }, hard: 3,
  /** hp: the armour of the robot; pilot: the cat on foot has its own. speed: of the robot. */
  hp: 100, pilot: HP, speed: 3, weapons: ['minigun', 'rocket', 'wrench'], color: 0x2f55c8, skills: ['vent', 'wall', 'hook', 'rain'].map(skill),
  passive: { id: 'nine', name: 'Chín mạng', desc: 'Tuna Can hỏng thì mèo văng ra, cầm cờ lê đánh tiếp. Đập chết một địch thì có Tuna Can mới.' },
};
/** Hidden from anything that goes through the list of agents, so the game does not offer it. */
Object.defineProperty(AGENTS, 'robot', { value: MEOWCHANIC, configurable: true });
export const roleName = ROLES[MEOWCHANIC.role].name;
