// A short list of words that no page, data file or test should carry, kept on the owner's computer only: one word per
// line in ~/.config/yizhou-private/words.txt (PRIVATE_WORDS_FILE= points somewhere else). Without the file the checks
// that use it are skipped, not passed.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const file = process.env.PRIVATE_WORDS_FILE || join(homedir(), '.config', 'yizhou-private', 'words.txt');
let words = [];
try { words = readFileSync(file, 'utf8').split('\n').map(s => s.trim()).filter(Boolean); } catch (e) { }
export const PRIVATE_WORDS = words;
export const noPrivateWords = words.length ? false : 'no private word list (~/.config/yizhou-private/words.txt)';
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// a word in Latin letters counts only as a whole word (not inside a longer name); any other word anywhere
const patterns = words.map(w => /^[A-Za-z'-]+$/.test(w) ? new RegExp(`(?<![\\p{L}])${esc(w)}(?![\\p{L}])`, 'iu') : new RegExp(esc(w), 'iu'));
/** how many of the words are in the text (never which: the test output must not name them) */
export const privateHits = text => patterns.filter(p => p.test(text)).length;
