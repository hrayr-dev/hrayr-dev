// Draws the static artwork: assets/network.svg (the "training run" header) and assets/about.svg.
// Run once after editing: node scripts/art.mjs   (stats.svg is drawn daily by build.mjs)
import { writeFileSync } from "node:fs";

export const NAVY = "#0b1628", SKY = "#7dd3fc", SLATE = "#94a3b8", WHITE = "#e2e8f0";
const T = 9; // seconds per training loop
// Fixed-seed random so the drawing only changes when this file does.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export const card = (w, h, label, body, extraStyle = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
  <style>
    .h{font:600 13px 'SFMono-Regular',Consolas,Menlo,monospace;letter-spacing:2px;fill:${SKY}}
    .m{font:500 13px 'SFMono-Regular',Consolas,Menlo,monospace;fill:${SLATE}}
    ${extraStyle}
  </style>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${NAVY}" stroke="${SKY}" stroke-opacity=".35" stroke-width="1.5"/>
  ${body}
</svg>\n`;

function network() {
  const W = 1200, H = 410;
  const inputs = ["Next.js", "React", "TypeScript", "Prisma", "PostgreSQL", "Node.js"];
  const layers = [[170, inputs.length], [310, 8], [450, 8], [590, 5], [700, 1]];
  const top = 60, bottom = 400;
  const nodes = layers.map(([x, n]) => Array.from({ length: n }, (_, i) => [x, top + ((bottom - top) * (i + 1)) / (n + 1)]));

  let edges = "", pulses = "";
  nodes.slice(0, -1).forEach((layer, l) =>
    layer.forEach(([x1, y1]) =>
      nodes[l + 1].forEach(([x2, y2]) => {
        const w = (0.08 + rnd() * 0.55).toFixed(2); // the "learned" weight this edge settles on
        edges += `<line x1="${x1}" y1="${y1.toFixed(1)}" x2="${x2}" y2="${y2.toFixed(1)}" style="--w:${w};stroke-opacity:${w};animation-delay:-${(rnd() * 0.4).toFixed(2)}s"/>`;
        if (rnd() < 0.3)
          pulses += `<line pathLength="100" x1="${x1}" y1="${y1.toFixed(1)}" x2="${x2}" y2="${y2.toFixed(1)}" style="animation-delay:${(l * 0.45 + rnd() * 0.3).toFixed(2)}s"/>`;
      })));

  const circles = nodes.flatMap((layer, l) => layer.map(([x, y]) =>
    `<circle class="n" cx="${x}" cy="${y.toFixed(1)}" r="${l === nodes.length - 1 ? 14 : 9}" style="animation-delay:${(l * 0.45).toFixed(2)}s"/><circle cx="${x}" cy="${y.toFixed(1)}" r="${l === nodes.length - 1 ? 5 : 3.2}" fill="${SKY}"/>`)).join("");
  const inLabels = nodes[0].map(([x, y], i) => `<text x="${x - 22}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" class="lab">${inputs[i]}</text>`).join("");
  const [ox, oy] = nodes.at(-1)[0];

  // Loss curve: noisy exponential decay inside the right-hand panel.
  const px = 900, py = 100, pw = 250, ph = 170;
  const pts = Array.from({ length: 60 }, (_, i) => {
    const t = i / 59, v = Math.exp(-4 * t) * 0.92 + 0.05 + (rnd() - 0.5) * 0.06 * (1 - t);
    return `${(px + t * pw).toFixed(1)},${(py + ph - v * ph).toFixed(1)}`;
  });

  const style = `
    .e line{stroke:${SKY};stroke-width:1.1}
    .p line{stroke:${WHITE};stroke-width:2.4;stroke-linecap:round;stroke-dasharray:0 100;opacity:0}
    .n{fill:${NAVY};stroke:${SKY};stroke-width:2}
    .lab{font:500 14px 'SFMono-Regular',Consolas,Menlo,monospace;fill:${WHITE}}
    .out{font:600 15px 'SFMono-Regular',Consolas,Menlo,monospace;fill:${SKY}}
    .loss{fill:none;stroke:${SKY};stroke-width:2.5;stroke-linejoin:round}
    .done{font:600 13px 'SFMono-Regular',Consolas,Menlo,monospace;fill:${SKY}}
    @media (prefers-reduced-motion:no-preference){
      .e line{animation:learn ${T}s ease-out infinite}
      .p line{animation:pulse ${T / 3}s linear infinite}
      .n{animation:fire ${T / 3}s ease-in-out infinite}
      .loss{stroke-dasharray:100;animation:draw ${T}s ease-out infinite}
      .bar{transform-box:fill-box;transform-origin:left;animation:fill ${T}s ease-out infinite}
      .done{animation:done ${T}s ease-out infinite}
    }
    @keyframes learn{0%{stroke-opacity:.04}70%,92%{stroke-opacity:var(--w)}100%{stroke-opacity:.04}}
    @keyframes pulse{0%{stroke-dasharray:0 100;stroke-dashoffset:0;opacity:1}60%{stroke-dasharray:8 100;stroke-dashoffset:-92;opacity:1}61%,100%{opacity:0}}
    @keyframes fire{0%,100%{stroke-opacity:.5}15%{stroke-opacity:1}}
    @keyframes draw{0%{stroke-dashoffset:100}70%,100%{stroke-dashoffset:0}}
    @keyframes fill{0%{transform:scaleX(0)}70%,100%{transform:scaleX(1)}}
    @keyframes done{0%,72%{opacity:0}78%,95%{opacity:1}100%{opacity:0}}`;

  const body = `
  <text x="40" y="44" class="h">// model: full-stack-v1 · training</text>
  <g class="e">${edges}</g>
  <g class="p">${pulses}</g>
  ${circles}
  ${inLabels}
  <text x="${ox + 26}" y="${oy + 5}" class="out">production</text>

  <rect x="${px - 24}" y="${py - 44}" width="${pw + 48}" height="${ph + 150}" rx="10" fill="#0f1f38" stroke="${SKY}" stroke-opacity=".2"/>
  <text x="${px}" y="${py - 18}" class="m">loss</text>
  <line x1="${px}" y1="${py + ph}" x2="${px + pw}" y2="${py + ph}" stroke="${SLATE}" stroke-opacity=".4"/>
  <line x1="${px}" y1="${py}" x2="${px}" y2="${py + ph}" stroke="${SLATE}" stroke-opacity=".4"/>
  <polyline class="loss" pathLength="100" points="${pts.join(" ")}"/>
  <text x="${px}" y="${py + ph + 36}" class="m">epoch</text>
  <rect x="${px}" y="${py + ph + 48}" width="${pw}" height="8" rx="4" fill="${SKY}" fill-opacity=".15"/>
  <rect class="bar" x="${px}" y="${py + ph + 48}" width="${pw}" height="8" rx="4" fill="${SKY}"/>
  <text x="${px}" y="${py + ph + 86}" class="done">✓ converged · ready to ship</text>`;
  return card(W, H, "Animated neural network whose inputs are Next.js, React, TypeScript, Prisma, PostgreSQL and Node.js and whose output is production, training until the loss converges", body, style);
}

function about() {
  const W = 1200, H = 270;
  const hi = (s) => `<tspan fill="${SKY}" font-weight="600">${s}</tspan>`;
  const stack = ["Next.js", "React", "TypeScript", "Tailwind", "Prisma", "PostgreSQL", "MySQL", "SQLite", "Node.js", "Three.js", "Figma", "Photoshop"];
  let x = 40;
  const chips = stack.map((s) => {
    const w = s.length * 7.8 + 22; // monospace, so width is predictable
    const chip = `<rect x="${x}" y="190" width="${w}" height="32" rx="16" fill="${SKY}" fill-opacity=".08" stroke="${SKY}" stroke-opacity=".45"/><text x="${x + w / 2}" y="211" text-anchor="middle" class="chip">${s}</text>`;
    x += w + 8;
    return chip;
  });
  const body = `
  <text x="40" y="44" class="h">// about</text>
  <text x="${W - 40}" y="44" text-anchor="end" class="h">hrayr.dev ↗</text>
  <text x="40" y="92" class="b">I'm a ${hi("Full Stack Engineer")} who enjoys ${hi("hard problems")}: I take them apart, find what really matters,</text>
  <text x="40" y="122" class="b">and build the ${hi("simplest solution that works")}, clean, tested and made to last.</text>
  <text x="40" y="152" class="b">Currently pursuing a ${hi("Master's degree in Artificial Intelligence")}.</text>
  ${chips.join("\n  ")}`;
  const style = `.b{font:400 19px 'Segoe UI',Helvetica,Arial,sans-serif;fill:${WHITE}}
    .chip{font:500 13px 'SFMono-Regular',Consolas,Menlo,monospace;fill:${WHITE}}`;
  return card(W, H, "About: I'm a Full Stack Engineer who enjoys hard problems: I take them apart, find what really matters, and build the simplest solution that works, clean, tested and made to last. Currently pursuing a Master's degree in Artificial Intelligence.", body, style);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync("assets/network.svg", network());
  writeFileSync("assets/about.svg", about());
}
