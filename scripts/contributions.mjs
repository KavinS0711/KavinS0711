// Draws the contribution graph as an animated SVG: a race car drives over it and lights up each active day.
// Needs GITHUB_TOKEN and GITHUB_REPOSITORY_OWNER. Run by .github/workflows/contributions.yml.
import { writeFileSync } from 'node:fs';

const login = process.env.GITHUB_REPOSITORY_OWNER;
const WEEKS = 27, SIZE = 26, GAP = 5, LEFT = 44, TOP = 58, SECONDS = 15, DRIVE = 0.8;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    query: 'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date weekday contributionCount contributionLevel}}}}}}',
    variables: { login },
  }),
});
const json = await res.json();
if (!json.data?.user) throw new Error(`GitHub API: ${JSON.stringify(json.errors ?? json)}`);
const weeks = json.data.user.contributionsCollection.contributionCalendar.weeks.slice(-WEEKS);

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const THEMES = {
  // GitHub's own contribution graph colours
  dark: { panel: '#0d1117', border: '#3d444d', empty: '#151b23', text: '#f0f6fc', muted: '#9198a1', levels: ['#033a16', '#196c2e', '#2ea043', '#56d364'] },
  light: { panel: '#ffffff', border: '#d1d9e0', empty: '#eff2f5', text: '#1f2328', muted: '#59636e', levels: ['#aceebb', '#4ac26b', '#2da44e', '#116329'] },
};

const step = SIZE + GAP, width = LEFT * 2 + weeks.length * step - GAP, height = TOP + 7 * step + 30;
const x = (w) => LEFT + w * step + SIZE / 2, y = (d) => TOP + d * step + SIZE / 2;
const x0 = x(0), x1 = x(weeks.length - 1), r = step / 2, run = x1 - x0, bend = Math.PI * r, total = 7 * run + 6 * bend;

// Left to right, hairpin, right to left, and so on down the seven weekdays
let route = `M${x0} ${y(0)}`;
for (let d = 0; d < 7; d++) {
  route += `H${d % 2 ? x0 : x1}`;
  if (d < 6) route += `a${r} ${r} 0 0 ${d % 2 ? 0 : 1} 0 ${step}`;
}
const reached = (w, d) => (d * (run + bend) + (d % 2 ? x1 - x(w) : x(w) - x0)) / total;

const count = weeks.flatMap((w) => w.contributionDays).reduce((n, d) => n + d.contributionCount, 0);
const month = (date) => new Date(date).toLocaleString('en', { month: 'short', timeZone: 'UTC' });

for (const [name, t] of Object.entries(THEMES)) {
  let cells = '', css = '', months = '', seen = '';
  weeks.forEach((week, w) => {
    const m = month(week.contributionDays[0].date);
    if (m !== seen && w < weeks.length - 1) { if (w || month(weeks[1].contributionDays[0].date) === m) months += `<text x="${x(w) - SIZE / 2}" y="${height - 10}">${m}</text>`; seen = m; }
    for (const day of week.contributionDays) {
      const box = `x="${x(w) - SIZE / 2}" y="${y(day.weekday) - SIZE / 2}" width="${SIZE}" height="${SIZE}" rx="6"`;
      cells += `<rect ${box} fill="${t.empty}"/>`;
      const level = LEVEL[day.contributionLevel];
      if (!level) continue;
      const at = +(reached(w, day.weekday) * DRIVE * 100).toFixed(2), id = `c${w}-${day.weekday}`;
      css += `@keyframes ${id}{0%,${at}%{opacity:0;transform:scale(.3)}${(at + 1).toFixed(2)}%{opacity:1;transform:scale(1.35)}${(at + 3).toFixed(2)}%,97%{opacity:1;transform:none}100%{opacity:0}}#${id}{animation-name:${id}}`;
      cells += `<rect id="${id}" class="day" ${box} fill="${t.levels[level - 1]}"/>`;
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${count} contributions in the last ${weeks.length} weeks">
<style>text{font:600 14px system-ui,-apple-system,"Segoe UI",sans-serif;fill:${t.muted}}.title{font-size:20px;fill:${t.text}}.day{transform-box:fill-box;transform-origin:center;animation:${SECONDS}s linear infinite}${css}@media (prefers-reduced-motion:reduce){.day{animation:none}.car{display:none}}</style>
<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="8" fill="${t.panel}" stroke="${t.border}"/>
<text class="title" x="${LEFT}" y="37">${count} contributions in ${weeks.length} weeks</text>${months}
${cells}
<g class="car"><g transform="scale(1.15)"><path d="M-15-7h3v14h-3zM13-8h3v16h-3z" fill="${t.text}"/><path d="M-13-3.500 0-4 4-2h11v4H4L0 4l-13-.5z" fill="#ff2a1f"/><path d="M-11-9h7v4h-7zM-11 5h7v4h-7zM5-8h6v3.500H5zM5 4.500h6V8H5z" fill="${name === 'dark' ? '#000' : '#222'}" stroke="${t.muted}" stroke-width=".7"/><circle cx="-1" r="2" fill="#ffd23f"/></g>
<animateMotion dur="${SECONDS}s" repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${DRIVE};1" path="${route}"/><animate attributeName="opacity" dur="${SECONDS}s" repeatCount="indefinite" values="1;1;0;0" keyTimes="0;${DRIVE};${DRIVE + 0.03};1"/></g>
</svg>`;
  writeFileSync(`assets/contributions-${name}.svg`, svg);
}
console.log(`${count} contributions drawn`);
