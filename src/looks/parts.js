// What differs in the markup of each design version. vite.config.js puts these into a copy of the live page's body.
const head = { 'field-guide': ['#F0EEE6', '#1A1A18'], grid: ['#FAFAFA', '#0A0A0A'], scrapbook: ['#F6F5F4', '#0A1030'] };
const NAMES = { 'field-guide': 'Field guide', grid: 'Grid', scrapbook: 'Scrapbook' };
const icon = { 'field-guide': ['%23141413', '%23FAF9F5'], grid: ['%23171717', '%23fff'], scrapbook: ['%23FFB110', '%2302093A'] };
const MARK = {
  // A mountain, a cross and the river: the city as an old plate.
  'field-guide': '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.6"/><path d="M4.5 25.5c5-1 7.5-9.5 12.5-9.5 3 0 4 3 6 3 2.5 0 3-2 5-2 3.5 0 4 7 7.5 8.5M17 16V8.5M14.7 10.8h4.6M7 29.5q2.5-2 5 0t5 0 5 0 5 0 5 0M12 33.5q2-1.6 4 0t4 0 4 0 4 0M12.5 22.5l1.5-2.5M16 23l1.5-3M20 24l1.3-2.6M25 24l1.2-2.6M29 24.5l1-2"/></svg>',
  grid: '<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20V4l9 9 9-9v16"/><rect x="10" y="18" width="4" height="4"/></svg>',
  scrapbook: '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><rect class="a" x="7" y="5" width="27" height="27" rx="8" transform="rotate(9 20 20)"/><rect class="b" x="5" y="7" width="28" height="28" rx="8"/><path d="M12 28V15.5l7 7.5 7-7.5V28"/></svg>',
};
const H1 = { 'field-guide': 'Montréal <em>Startup</em> Map', grid: 'Montréal Startup Map', scrapbook: 'Montréal <span class="pill">Startup</span> Map<svg class="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v6M20.5 6l-4 4M4 6.5l3.5 3.5"/></svg>' };
export const LOOK_IDS = Object.keys(NAMES);
export function page(look, live) {
  const swap = (s, from, to) => { if (s.split(from).length !== 2) throw new Error(`${look}: expected one "${from}" in index.html`); return s.replace(from, () => to); };
  const nav = `<nav id="looks" aria-label="Design versions">${LOOK_IDS.map(id => `<a href="../${id}/"${id === look ? ' aria-current="page"' : ''}>${NAMES[id]}</a>`).join('')}<a href="../../">Live</a></nav>`;
  let s = live;
  s = swap(s, '<html lang="en">', `<html lang="en" data-look="${look}" data-root="../../">`);
  s = swap(s, '<title>Montréal startup map</title>', `<title>Montréal startup map: ${NAMES[look]}</title>\n<meta name="robots" content="noindex">\n<link rel="stylesheet" href="/src/looks/switch.css">\n<link rel="stylesheet" href="/src/looks/${look}.css">`);
  s = swap(s, 'content="#FCFDFD"', `content="${head[look][0]}"`); s = swap(s, 'content="#0F1113"', `content="${head[look][1]}"`);
  s = s.replace(/(%3Crect width='32' height='32' rx='9' fill=')%231F4FFF/, `$1${icon[look][0]}`).replace("stroke='%23fff' stroke-width='3.6'", `stroke='${icon[look][1]}' stroke-width='3.6'`).replace(/%3Ccircle cx='24'.*?\/%3E/, '');
  s = s.replace(/<svg class="mark".*?<\/svg>/s, () => MARK[look]);
  s = swap(s, '<h1>Montréal Startup Map</h1>', `<h1>${H1[look]}</h1>`);
  return swap(s, '<div id="tools">', nav + '\n<div id="tools">');
}
