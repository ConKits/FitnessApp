// Seed exercise library and routines.
// Ladders start at an intermediate level: level 0 is the first rung shown, and
// `level` is the rung you are currently working at. Targets are sets x reps
// (or sets x seconds for holds) at the current level.

const ex = (id, name, category, group, equipment, levels, level, sets, reps, type = 'reps') =>
  ({ id, name, category, group, equipment, type, levels, level, target: { sets, reps } });

const CATEGORIES = [
  { id: 'push', name: 'Push' },
  { id: 'pull', name: 'Pull' },
  { id: 'legs', name: 'Legs' },
  { id: 'skills', name: 'Skills' },
];

const SEED_EXERCISES = [
  // ---------- PUSH ----------
  ex('ring-dip', 'Ring dips', 'push', 'Chest & triceps', 'Rings',
    ['Full ring dip', 'Ring dip, 2 s pause at bottom', 'RTO ring dip (rings turned out)', 'Bulgarian ring dip', 'Weighted ring dip'],
    0, 3, 10),
  ex('push-up', 'Push-ups', 'push', 'Chest & triceps', 'Floor / rings',
    ['Standard push-up', 'Feet-elevated push-up', 'Ring push-up', 'RTO ring push-up', 'Archer push-up', 'Pseudo-planche push-up'],
    1, 3, 15),
  ex('pelican-curl', 'Pelican curls', 'push', 'Chest & triceps', 'Rings',
    ['High-incline pelican (feet far forward)', 'Mid-incline pelican', 'Low-incline pelican', 'Full pelican curl'],
    0, 3, 8),
  ex('ring-tricep-ext', 'Ring tricep extensions', 'push', 'Chest & triceps', 'Rings',
    ['Steep angle (~45°)', 'Shallower angle (~30°)', 'Near horizontal', 'Feet-elevated'],
    0, 3, 10),
  ex('pike-push-up', 'Pike push-ups', 'push', 'Shoulders', 'Floor',
    ['Pike push-up', 'Feet-elevated pike push-up', 'Wall handstand push-up negative', 'Wall handstand push-up'],
    0, 3, 10),

  // ---------- PULL ----------
  ex('pull-up', 'Pull-ups', 'pull', 'Back & biceps', 'Pull-up bar',
    ['Full pull-up', 'Chest-to-bar pull-up', 'L-sit pull-up', 'Archer pull-up', 'Typewriter pull-up', 'One-arm negative'],
    0, 3, 3),
  ex('chin-up', 'Chin-ups', 'pull', 'Back & biceps', 'Pull-up bar',
    ['Full chin-up', 'L-sit chin-up', 'Archer chin-up'],
    0, 3, 5),
  ex('ring-row', 'Ring rows', 'pull', 'Back & biceps', 'Rings',
    ['Horizontal ring row', 'Feet-elevated ring row', 'Archer ring row', 'Tuck front lever row'],
    0, 3, 10),
  ex('ring-curl', 'Ring bicep curls', 'pull', 'Back & biceps', 'Rings',
    ['Steep angle (~45°)', 'Shallower angle (~30°)', 'Near horizontal'],
    0, 3, 10),
  ex('ring-face-pull', 'Ring face pulls', 'pull', 'Rear delts', 'Rings',
    ['Steep angle', 'Shallow angle', 'Near horizontal'],
    0, 3, 12),

  // ---------- LEGS ----------
  ex('squat', 'Squats', 'legs', 'Quads', 'None',
    ['Bodyweight squat', 'Jump squat', 'Ring-assisted pistol squat', 'Box pistol squat', 'Full pistol squat'],
    1, 3, 15),
  ex('split-squat', 'Split squats', 'legs', 'Quads', 'None',
    ['Bulgarian split squat', 'Jumping Bulgarian split squat', 'Assisted shrimp squat', 'Shrimp squat'],
    0, 3, 10),
  ex('nordic-curl', 'Nordic curls', 'legs', 'Hamstrings & glutes', 'Anchor for feet',
    ['Nordic negative', 'Partial-range Nordic', 'Full Nordic curl'],
    0, 3, 5),
  ex('glute-bridge', 'Glute bridges', 'legs', 'Hamstrings & glutes', 'None',
    ['Single-leg glute bridge', 'Single-leg hip thrust (shoulders elevated)', 'Ring hamstring curl'],
    0, 3, 12),
  ex('calf-raise', 'Calf raises', 'legs', 'Calves', 'Step',
    ['Single-leg calf raise', 'Single-leg calf raise off a step', 'Single-leg calf raise, 2 s pause at top'],
    0, 3, 15),
];

const SEED_ROUTINES = [
  { id: 'r-push', name: 'Push day', items: ['ring-dip', 'push-up', 'pelican-curl', 'ring-tricep-ext', 'pike-push-up'] },
  { id: 'r-pull', name: 'Pull day', items: ['pull-up', 'ring-row', 'chin-up', 'ring-curl', 'ring-face-pull'] },
  { id: 'r-legs', name: 'Leg day', items: ['squat', 'split-squat', 'nordic-curl', 'glute-bridge', 'calf-raise'] },
];

// "How to" videos (Calixpert YouTube shorts, matched by title on the channel).
// `video` is the exercise's general video; `levels` maps a progression name to its own video.
// These are merged into saved data only where no link was set yet, so your own links are never replaced.
const yt = (id) => `https://www.youtube.com/shorts/${id}`;
const SEED_VIDEOS = {
  'ring-dip': { video: yt('2GEtFoRl2Ig'), levels: { 'Full ring dip': yt('2GEtFoRl2Ig') } },
  'push-up': {
    video: yt('RyogUuWb2qE'),
    levels: {
      'Standard push-up': yt('RyogUuWb2qE'),
      'Feet-elevated push-up': yt('x3XztsyxHp4'),
      'Ring push-up': yt('JVewJEnKxQA'),
      'Archer push-up': yt('nMqvp-guIPo'),
      'Pseudo-planche push-up': yt('RQynYEULm2I'),
    },
  },
  'pike-push-up': { video: yt('shEnAXgc9y4'), levels: { 'Pike push-up': yt('shEnAXgc9y4') } },
  'pull-up': { video: yt('1Hh8HHrYeoo'), levels: { 'Full pull-up': yt('1Hh8HHrYeoo') } },
  'chin-up': { video: yt('qMeAiDAps50'), levels: { 'Full chin-up': yt('qMeAiDAps50') } },
  'ring-row': { video: yt('4MrjZj2ZijQ'), levels: {} },
  'ring-face-pull': { video: yt('etTFO23XeC0'), levels: { 'Steep angle': yt('etTFO23XeC0') } },
  'squat': {
    video: yt('H9GIaOK2vBc'),
    levels: { 'Bodyweight squat': yt('H9GIaOK2vBc'), 'Jump squat': yt('H4mVcGRmQhI'), 'Full pistol squat': yt('pl7uLvo4EVM') },
  },
  'split-squat': { video: yt('XuyvNUv7jec'), levels: { 'Bulgarian split squat': yt('XuyvNUv7jec') } },
  'glute-bridge': { video: yt('omXcDmLBtzc'), levels: {} },
  'calf-raise': { video: yt('hzugds_d2Hk'), levels: {} },
};
