// Writes the maps as JSON for Blender: node art/dump.mjs <folder>
import { writeFileSync } from 'node:fs';
import { MAPS } from '../shared/maps.js';
for (const m of Object.values(MAPS)) writeFileSync(`${process.argv[2]}/${m.id}.json`, JSON.stringify(m));
