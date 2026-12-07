// Prints the voice packs as JSON for scripts/generate-voices.py. Run with: node scripts/dump-voices.ts
import { VOICES } from '../src/voices.ts';
console.log(JSON.stringify(VOICES));
