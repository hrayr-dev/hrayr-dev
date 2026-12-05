// Builds the tracklist in README.md plus assets/stats.svg and assets/activity.svg from the GitHub API.
// Run: GITHUB_TOKEN=... LOGIN=hrayr-dev node scripts/build.mjs
// Preview with fake data: DEMO=1 OUT=/some/dir node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const LOGIN = process.env.LOGIN ?? "hrayr-dev";
const OUT = process.env.OUT ?? ".";
// Retro palette: cream paper, chocolate ink, 70s stripe colours.
const CREAM = "#f3e9d2", INK = "#3b2a20", STRIPES = ["#2a9d8f", "#f2b134", "#e8692c", "#c8442f"];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

async function fetchData() {
  const { user } = await gql(
    `query($login:String!){ user(login:$login){
      createdAt
      repositories(ownerAffiliations:OWNER, isFork:false, first:100, orderBy:{field:PUSHED_AT, direction:DESC}){
        nodes{ name url description isPrivate stargazerCount primaryLanguage{ name } } }
      contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
    } }`,
    { login: LOGIN },
  );
  // Lifetime totals: the API caps each contributionsCollection at one year, so walk year by year.
  let commits = 0, prs = 0;
  for (let y = new Date(user.createdAt).getUTCFullYear(); y <= new Date().getUTCFullYear(); y++) {
    const { user: u } = await gql(
      `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
        contributionsCollection(from:$from,to:$to){ totalCommitContributions totalPullRequestContributions } } }`,
      { login: LOGIN, from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` },
    );
    commits += u.contributionsCollection.totalCommitContributions;
    prs += u.contributionsCollection.totalPullRequestContributions;
  }
  const repos = user.repositories.nodes;
  const cal = user.contributionsCollection.contributionCalendar;
  return {
    tracks: repos.filter((r) => !r.isPrivate && r.name.toLowerCase() !== LOGIN.toLowerCase()),
    stats: { prs, commits, stars: repos.reduce((n, r) => n + r.stargazerCount, 0) },
    days: cal.weeks.flatMap((w) => w.contributionDays),
    total: cal.totalContributions,
  };
}

function demoData() {
  const days = Array.from({ length: 365 }, (_, i) => ({
    date: new Date(Date.now() - (364 - i) * 864e5).toISOString().slice(0, 10),
    contributionCount: Math.max(0, Math.round(6 * Math.sin(i / 9) + 4 * Math.random() + (i % 7 > 4 ? -6 : 0))),
  }));
  return {
    tracks: [
      { name: "FoodMood", url: "#", description: "Mood-based dish recommendations <for> restaurant guests", primaryLanguage: { name: "TypeScript" } },
      { name: "nazha-tours", url: "#", description: null, primaryLanguage: null },
    ],
    stats: { prs: 42, commits: 1873, stars: 7 },
    days,
    total: days.reduce((n, d) => n + d.contributionCount, 0),
  };
}

export function tracklistHtml(tracks) {
  const head = `<h3>📼 Tracklist · Side A</h3>`;
  if (!tracks.length) return `${head}\n<i>Still recording… public projects will land here.</i>`;
  const rows = tracks.slice(0, 10).map((r, i) => {
    const lang = r.primaryLanguage ? ` <sub>· ${esc(r.primaryLanguage.name)}</sub>` : "";
    const desc = r.description ? `<br><sub>${esc(r.description)}</sub>` : "";
    return `<code>${String(i + 1).padStart(2, "0")}</code>&nbsp; <a href="${esc(r.url)}"><b>${esc(r.name)}</b></a>${lang}${desc}`;
  });
  return `${head}\n${rows.join("<br><br>\n")}`;
}

const svgHead = (w, h, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
  <style>.l{font:700 14px 'Courier New',Courier,monospace;letter-spacing:3px;fill:${INK}}.d{font:900 30px 'Cooper Black','Arial Black',Impact,sans-serif;fill:${CREAM}}</style>
  <rect x="10" y="10" width="${w - 10}" height="${h - 10}" rx="14" fill="${INK}"/>
  <rect x="2" y="2" width="${w - 12}" height="${h - 12}" rx="14" fill="${CREAM}" stroke="${INK}" stroke-width="4"/>
  ${[...STRIPES].reverse().map((c, i) => `<rect x="4" y="${14 + i * 5}" width="${w - 16}" height="5" fill="${c}"/>`).join("")}`;

// A tape-counter style bar: each number shown as digit wheels.
export function statsSvg({ prs, commits, stars }) {
  const items = [["PULL REQUESTS", prs], ["COMMITS", commits], ["STARS", stars]];
  const W = 1200, H = 150, col = W / items.length;
  const parts = items.map(([label, n], i) => {
    const digits = String(n).padStart(4, "0").split("");
    const bw = 36, gap = 6, total = digits.length * bw + (digits.length - 1) * gap;
    const x0 = i * col + (col - total) / 2;
    const wheels = digits.map((d, j) => {
      const x = x0 + j * (bw + gap);
      return `<rect x="${x}" y="66" width="${bw}" height="50" rx="6" fill="${INK}"/><text x="${x + bw / 2}" y="102" text-anchor="middle" class="d">${d}</text>`;
    });
    const sep = i ? `<line x1="${i * col}" y1="44" x2="${i * col}" y2="${H - 26}" stroke="${INK}" stroke-width="2" stroke-dasharray="4 4"/>` : "";
    return `${sep}<text x="${i * col + col / 2}" y="56" text-anchor="middle" class="l">${label}</text>${wheels.join("")}`;
  });
  return `${svgHead(W, H, `${prs} pull requests, ${commits} commits, ${stars} stars`)}\n  ${parts.join("\n  ")}\n</svg>\n`;
}

// Last 12 months of contributions drawn as an audio waveform, one bar per day.
export function activitySvg(days, total) {
  const W = 1200, H = 240, x0 = 40, x1 = W - 40, mid = 148, amp = 66;
  const max = Math.max(1, ...days.map((d) => d.contributionCount));
  const step = (x1 - x0) / days.length, bw = Math.max(1, step * 0.6);
  const bars = days.map((d, i) => {
    const h = d.contributionCount ? Math.max(4, Math.sqrt(d.contributionCount / max) * amp) : 2;
    const fill = STRIPES[Math.min(3, Math.floor((d.contributionCount / max) * 4))];
    return `<rect fill="${fill}" x="${(x0 + i * step).toFixed(1)}" y="${(mid - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${(2 * h).toFixed(1)}" rx="${(bw / 2).toFixed(1)}"/>`;
  });
  const months = days.flatMap((d, i) =>
    d.date.endsWith("-01")
      ? [`<text x="${(x0 + i * step).toFixed(1)}" y="${H - 24}" class="l" style="letter-spacing:1px;font-size:12px">${new Date(d.date + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" }).toUpperCase()}</text>`]
      : [],
  );
  return `${svgHead(W, H, `${total} contributions in the last 12 months`)}
  <text x="${x0}" y="62" class="l">SIDE B · ACTIVITY · LAST 12 MONTHS</text>
  <text x="${x1}" y="62" text-anchor="end" class="l">${total.toLocaleString("en")} CONTRIBUTIONS</text>
  <line x1="${x0}" y1="${mid}" x2="${x1}" y2="${mid}" stroke="${INK}" stroke-dasharray="3 4"/>
  <g>${bars.join("")}</g>
  ${months.join("")}
</svg>\n`;
}

function replaceBetween(text, start, end, body) {
  const a = text.indexOf(start), b = text.indexOf(end);
  if (a < 0 || b < a) throw new Error(`README is missing ${start} / ${end} markers`);
  return text.slice(0, a + start.length) + "\n" + body + "\n" + text.slice(b);
}

// Self-check: user text is escaped and an empty tracklist still renders.
console.assert(tracklistHtml([{ name: "<x>", url: "u", description: "a&b" }]).includes("&lt;x&gt;") && tracklistHtml([]).includes("Still recording"));

const data = process.env.DEMO ? demoData() : await fetchData();
mkdirSync(join(OUT, "assets"), { recursive: true });
writeFileSync(join(OUT, "assets/stats.svg"), statsSvg(data.stats));
writeFileSync(join(OUT, "assets/activity.svg"), activitySvg(data.days, data.total));
const readme = readFileSync("README.md", "utf8");
writeFileSync(join(OUT, "README.md"), replaceBetween(readme, "<!-- TRACKS:START -->", "<!-- TRACKS:END -->", tracklistHtml(data.tracks)));
console.log(`tracks=${data.tracks.length} prs=${data.stats.prs} commits=${data.stats.commits} stars=${data.stats.stars} contributions=${data.total}`);
