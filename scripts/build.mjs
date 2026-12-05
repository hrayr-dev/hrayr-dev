// Builds the project list in README.md and assets/stats.svg from the GitHub API.
// Run: GITHUB_TOKEN=... LOGIN=hrayr-dev node scripts/build.mjs
// Preview with fake data: DEMO=1 OUT=/some/dir node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const LOGIN = process.env.LOGIN ?? "hrayr-dev";
const OUT = process.env.OUT ?? ".";
const NAVY = "#0b1628", SKY = "#7dd3fc", SLATE = "#94a3b8";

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
  return {
    projects: repos.filter((r) => !r.isPrivate && r.name.toLowerCase() !== LOGIN.toLowerCase()),
    stats: { prs, commits, stars: repos.reduce((n, r) => n + r.stargazerCount, 0) },
  };
}

const demoData = () => ({
  projects: [
    { name: "FoodMood", url: "#", description: "Mood-based dish recommendations <for> restaurant guests", primaryLanguage: { name: "TypeScript" } },
    { name: "nazha-tours", url: "#", description: null, primaryLanguage: null },
  ],
  stats: { prs: 42, commits: 1873, stars: 7 },
});

export function projectsHtml(projects) {
  const head = `<h3>Projects</h3>`;
  if (!projects.length) return `${head}\n<i>Projects will appear here as they are published.</i>`;
  const rows = projects.slice(0, 8).map((r, i) => {
    const lang = r.primaryLanguage ? ` <sub>· ${esc(r.primaryLanguage.name)}</sub>` : "";
    const desc = r.description ? `<br><sub>${esc(r.description)}</sub>` : "";
    return `<code>${String(i + 1).padStart(2, "0")}</code>&nbsp; <a href="${esc(r.url)}"><b>${esc(r.name)}</b></a>${lang}${desc}`;
  });
  return `${head}\n${rows.join("<br><br>\n")}`;
}

export function statsSvg({ prs, commits, stars }) {
  const items = [["PULL REQUESTS", prs], ["COMMITS", commits], ["STARS", stars]];
  const W = 1200, H = 130, col = W / items.length;
  const parts = items.map(([label, n], i) => {
    const cx = i * col + col / 2;
    const sep = i ? `<line x1="${i * col}" y1="30" x2="${i * col}" y2="${H - 30}" stroke="${SKY}" stroke-opacity=".2"/>` : "";
    return `${sep}<text x="${cx}" y="68" text-anchor="middle" class="n">${n.toLocaleString("en")}</text><text x="${cx}" y="96" text-anchor="middle" class="l">${label}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${prs} pull requests, ${commits} commits, ${stars} stars">
  <style>.n{font:600 40px 'Segoe UI',Helvetica,Arial,sans-serif;fill:${SKY}}.l{font:600 13px 'Segoe UI',Helvetica,Arial,sans-serif;letter-spacing:3px;fill:${SLATE}}</style>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="${NAVY}" stroke="${SKY}" stroke-opacity=".35" stroke-width="1.5"/>
  ${parts.join("\n  ")}
</svg>\n`;
}

function replaceBetween(text, start, end, body) {
  const a = text.indexOf(start), b = text.indexOf(end);
  if (a < 0 || b < a) throw new Error(`README is missing ${start} / ${end} markers`);
  return text.slice(0, a + start.length) + "\n" + body + "\n" + text.slice(b);
}

// Self-check: user text is escaped and an empty list still renders.
console.assert(projectsHtml([{ name: "<x>", url: "u", description: "a&b" }]).includes("&lt;x&gt;") && projectsHtml([]).includes("will appear"));

const data = process.env.DEMO ? demoData() : await fetchData();
mkdirSync(join(OUT, "assets"), { recursive: true });
writeFileSync(join(OUT, "assets/stats.svg"), statsSvg(data.stats));
const readme = readFileSync("README.md", "utf8");
writeFileSync(join(OUT, "README.md"), replaceBetween(readme, "<!-- PROJECTS:START -->", "<!-- PROJECTS:END -->", projectsHtml(data.projects)));
console.log(`projects=${data.projects.length} prs=${data.stats.prs} commits=${data.stats.commits} stars=${data.stats.stars}`);
