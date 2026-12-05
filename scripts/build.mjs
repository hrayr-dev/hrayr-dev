// Draws assets/stats.svg (live numbers) from the GitHub API. Run daily by the workflow.
// Run: GITHUB_TOKEN=... LOGIN=hrayr-dev node scripts/build.mjs
// Preview with fake data: DEMO=1 OUT=/some/dir node scripts/build.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { card, SKY } from "./art.mjs";

const LOGIN = process.env.LOGIN ?? "hrayr-dev";
const OUT = process.env.OUT ?? ".";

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

async function fetchStats() {
  const { user } = await gql(
    `query($login:String!){ user(login:$login){ createdAt
      repositories(ownerAffiliations:OWNER, isFork:false, first:100){ nodes{ stargazerCount } } } }`,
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
  return { prs, commits, stars: user.repositories.nodes.reduce((n, r) => n + r.stargazerCount, 0) };
}

export function statsSvg({ prs, commits, stars }) {
  const items = [["pull requests", prs], ["commits", commits], ["stars", stars]];
  const W = 1200, H = 170, col = (W - 80) / items.length;
  const parts = items.map(([label, n], i) => {
    const cx = 40 + i * col + col / 2;
    const sep = i ? `<line x1="${40 + i * col}" y1="78" x2="${40 + i * col}" y2="${H - 26}" stroke="${SKY}" stroke-opacity=".2"/>` : "";
    return `${sep}<text x="${cx}" y="112" text-anchor="middle" class="n">${n.toLocaleString("en")}</text><text x="${cx}" y="140" text-anchor="middle" class="m">${label}</text>`;
  });
  const style = `.n{font:600 42px 'Segoe UI',Helvetica,Arial,sans-serif;fill:${SKY}}`;
  const body = `<text x="40" y="44" class="h">// live metrics</text>
  ${parts.join("\n  ")}`;
  return card(W, H, `${prs} pull requests, ${commits} commits, ${stars} stars`, body, style);
}

const stats = process.env.DEMO ? { prs: 42, commits: 1873, stars: 7 } : await fetchStats();
mkdirSync(join(OUT, "assets"), { recursive: true });
writeFileSync(join(OUT, "assets/stats.svg"), statsSvg(stats));
console.log(`prs=${stats.prs} commits=${stats.commits} stars=${stats.stars}`);
