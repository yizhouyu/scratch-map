// A small example to start from: copy this file over visited.js, then replace the rows with your own trips.
// Every field is explained at the top of visited.js.

const yt = id => 'https://www.youtube.com/watch?v=' + id;

// The country you live in. On the world map, the list of years offers a year only if you went somewhere else that year.
export const HOME = 'USA';

export const TRIPS = [
  // a trip the two of you took together: leave `who` out
  { when: '2024-05', where: ['JPN'], zh: '东京、京都', en: 'Tokyo, Kyoto' },
  // a US state lights up the United States too
  { when: '2023-08', where: ['US-CA'], zh: '旧金山、优胜美地', en: 'San Francisco, Yosemite', vlog: yt('YOUR_VIDEO_ID') },
  // one trip, two places: each place gets its own words
  { when: '2022-12', to: '2023-01', where: {
    'US-NV': { zh: '拉斯维加斯', en: 'Las Vegas' },
    'US-AZ': { zh: '大峡谷南缘', en: 'Grand Canyon, South Rim' } } },
  // several videos of one trip: a short title for each, and the card lists them all
  { when: '2021-07', where: ['ISL'], zh: '环岛自驾', en: 'Around the island by car', vlogs: [
    { zh: '黄金圈', en: 'The Golden Circle', url: yt('YOUR_VIDEO_ID') },
    { zh: '冰河湖', en: 'Jökulsárlón', url: yt('YOUR_OTHER_VIDEO_ID') }] },
  // a Chinese province lights up China too
  { when: '2019-10', where: ['CN-SC'], zh: '成都、九寨沟', en: 'Chengdu, Jiuzhaigou' },
  // only one of you went, and you no longer know when
  { when: '', where: ['ITA'], who: 'me', zh: '罗马', en: 'Rome' },
  // each of you has been, on different trips
  { when: '', where: ['GBR'], who: 'both', zh: '', en: '' },
];
