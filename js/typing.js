// Finger map, story chapters, home row words and magic words.

export const FINGERS = [
  { name: 'left pinky', keys: 'qaz', home: 'a', biome: 'snowfield', color: '#9fd8ff' },
  { name: 'left ring', keys: 'wsx', home: 's', biome: 'autumn woods', color: '#ff9a4d' },
  { name: 'left middle', keys: 'edc', home: 'd', biome: 'lake', color: '#4d8dff' },
  { name: 'left index', keys: 'rfvtgb', home: 'f', biome: 'jungle', color: '#35c46a' },
  { name: 'right index', keys: 'yhnujm', home: 'j', biome: 'meadow', color: '#b6e04a' },
  { name: 'right middle', keys: 'ik,', home: 'k', biome: 'village', color: '#ff6f7d' },
  { name: 'right ring', keys: 'ol.', home: 'l', biome: 'desert', color: '#ffd166' },
  { name: 'right pinky', keys: 'p;/', home: ';', biome: 'crystal field', color: '#c58bff' },
];

export function fingerOf(char) {
  return char ? FINGERS.findIndex((finger) => finger.keys.includes(char)) : -1;
}

const STORY = [
  'the sun wakes the sleepy hills. birds sing as you ride past. a soft rain falls, then a rainbow opens over the lake.',
  'a giant whale swims across the sky. you wave and chase it with your kite. butterflies dance around your wheels.',
  'the evening turns cool and snow begins to drift. a red balloon floats home. the moon smiles and the stars come out.',
  'the whole town counts down and a rocket leaps up. everyone claps. bright fireworks fill the quiet night.',
];

// Typing one of these brings it into the sky.
const STORY_MAGIC = {
  sun: 'sun', birds: 'birds', rain: 'rain', rainbow: 'rainbow', whale: 'whale', kite: 'kite',
  butterflies: 'butterflies', snow: 'snow', balloon: 'balloon', moon: 'moon', stars: 'stars',
  rocket: 'rocket', fireworks: 'fireworks',
};
const HOME_MAGIC = { flash: 'fireworks', flag: 'kite', ash: 'snow', glad: 'butterflies', fall: 'stars' };

export function magicOf(word, mode) {
  const table = mode === 'home' ? HOME_MAGIC : STORY_MAGIC;
  return Object.hasOwn(table, word) ? table[word] : null;
}

const HOME_WORDS = (
  'a as ad add ads all ask dad dads sad fall falls flag flags flash flask glad glass gas had has ' +
  'half hall halls salad salads shall dash ash'
).split(' ');

// Fingers that have typed less, or slipped more, get picked more often.
function weightOf(word, stats) {
  const total = stats.hits.reduce((sum, n) => sum + n, 0) || 1;
  let weight = HOME_MAGIC[word] ? 0.45 : 0.2;
  for (const char of word) {
    const f = fingerOf(char);
    const share = stats.hits[f] / total;
    const slipRate = stats.misses[f] / (stats.hits[f] + stats.misses[f] || 1);
    weight += (Math.max(0, 0.125 - share) * 4 + slipRate * 2) / word.length;
  }
  return weight;
}

function pickWord(stats, previous) {
  const weights = HOME_WORDS.map((word) => (word === previous ? 0 : weightOf(word, stats)));
  let roll = Math.random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < HOME_WORDS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return HOME_WORDS[i];
  }
  return HOME_WORDS[0];
}

export function makeLapText(mode, chapter, stats) {
  if (mode !== 'home') return STORY[chapter % STORY.length];
  let text = '';
  let word = '';
  while (text.length < 100) {
    word = pickWord(stats, word);
    text += text ? ` ${word}` : word;
  }
  return text;
}
