// Draws the artwork as VS Code-style dark windows: assets/network.svg and assets/about.svg.
// Run after editing: node scripts/art.mjs
import { readFileSync, writeFileSync } from "node:fs";

// Sidebar icons: VS Code Codicons, © Microsoft, CC BY 4.0 — https://github.com/microsoft/vscode-codicons
const ICONS = JSON.parse(readFileSync(new URL("./codicons.json", import.meta.url), "utf8"));

// Dark+ palette
const C = {
  editor: "#1e1e1e", side: "#252526", title: "#3c3c3c", activity: "#333333", status: "#007acc",
  line: "#858585", text: "#d4d4d4", ui: "#cccccc",
  kw: "#569cd6", ctrl: "#c586c0", str: "#ce9178", prop: "#9cdcfe", varb: "#4fc1ff", fn: "#dcdcaa", type: "#4ec9b0", cmt: "#6a9955", num: "#b5cea8",
};
const MONO = "Menlo,Consolas,'DejaVu Sans Mono','Courier New',monospace";
const T = 9; // seconds per training loop
let seed = 7; // fixed seed so the drawing only changes when this file does
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Syntax tokens: [text, colour]
const k = (s) => [s, C.kw], ct = (s) => [s, C.ctrl], s_ = (s) => [`"${s}"`, C.str], p = (s) => [s, C.prop],
  v = (s) => [s, C.varb], f = (s) => [s, C.fn], ty = (s) => [s, C.type], cm = (s) => [s, C.cmt], o = (s) => [s, C.text], nm = (s) => [s, C.num];

const codeLine = (x, y, tokens) =>
  `<text x="${x}" y="${y}" class="code" xml:space="preserve">${tokens.map(([t, c]) => `<tspan fill="${c}">${t.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</tspan>`).join("")}</text>`;

function window({ w, h, tab, tabColor, tabGlyph, title, label, body, style = "", status }) {
  const icon = (name, y, color) => `<g transform="translate(12 ${y}) scale(${24 / ICONS[name].size})" fill="${color}">${ICONS[name].paths.join("")}</g>`;
  const activityIcons = ["files", "search", "source-control", "debug-alt", "extensions"]
    .map((n, i) => icon(n, 44 + i * 48, i ? C.line : "#ffffff")).join("")
    + icon("account", h - 22 - 88, C.line) + icon("settings-gear", h - 22 - 44, C.line);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
  <!-- Sidebar icons: VS Code Codicons, © Microsoft, CC BY 4.0, https://github.com/microsoft/vscode-codicons -->
  <style>
    .code{font:15px ${MONO}}
    .ui{font:12px -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;fill:${C.ui}}
    .ln{font:14px ${MONO};fill:${C.line}}
    ${style}
  </style>
  <rect width="${w}" height="${h}" fill="${C.editor}"/>
  <!-- title bar -->
  <rect width="${w}" height="30" fill="${C.title}"/>
  <circle cx="18" cy="15" r="6" fill="#ff5f57"/><circle cx="38" cy="15" r="6" fill="#febc2e"/><circle cx="58" cy="15" r="6" fill="#28c840"/>
  <text x="${w / 2}" y="19" text-anchor="middle" class="ui">${title}</text>
  <!-- activity bar -->
  <rect y="30" width="48" height="${h - 52}" fill="${C.activity}"/>
  <rect x="0" y="38" width="2" height="36" fill="#ffffff"/>
  ${activityIcons}
  <!-- tabs -->
  <rect x="48" y="30" width="${w - 48}" height="35" fill="${C.side}"/>
  <rect x="48" y="30" width="170" height="35" fill="${C.editor}"/>
  <text x="62" y="52" font-family="${MONO}" font-size="12" font-weight="700" fill="${tabColor}">${tabGlyph}</text>
  <text x="${tabGlyph.length > 2 ? 90 : 84}" y="52" class="ui" style="fill:#ffffff">${tab}</text>
  <text x="200" y="52" class="ui" style="fill:${C.line}">×</text>
  ${body}
  <!-- status bar -->
  <rect y="${h - 22}" width="${w}" height="22" fill="${C.status}"/>
  <text x="12" y="${h - 7}" class="ui" xml:space="preserve" style="fill:#fff">⎇ main    ⊗ 0  ⚠ 0</text>
  <text x="${w - 12}" y="${h - 7}" text-anchor="end" class="ui" xml:space="preserve" style="fill:#fff">${status}</text>
</svg>\n`;
}

// RAG output: question -> pgvector -> top-5 docs (light up one by one) -> llm -> answer.
function ragOutput(cy) {
  const box = (x, w, label, color, cls = "") =>
    `<rect class="${cls}" x="${x}" y="${cy - 20}" width="${w}" height="40" rx="4" fill="${C.side}" stroke="${color}"/><text x="${x + w / 2}" y="${cy + 5}" text-anchor="middle" class="code" fill="${color}">${label}</text>`;
  const arrow = (x1, x2) => `<line x1="${x1}" y1="${cy}" x2="${x2 - 6}" y2="${cy}" stroke="${C.line}" stroke-width="1.5"/><path d="M${x2 - 8} ${cy - 5} L${x2} ${cy} L${x2 - 8} ${cy + 5}Z" fill="${C.line}"/>`;
  const docs = Array.from({ length: 5 }, (_, i) => {
    const x = 450 + i * 40;
    return `<g style="animation-delay:${(i * 0.25).toFixed(2)}s" class="doc"><rect x="${x}" y="${cy - 22}" width="30" height="44" rx="3"/></g>`
      + [0, 1, 2].map((j) => `<line x1="${x + 7}" y1="${cy - 10 + j * 9}" x2="${x + 23}" y2="${cy - 10 + j * 9}" stroke="${C.line}" stroke-width="1.5"/>`).join("");
  }).join("");
  return `${box(122, 120, "question", C.varb)}${arrow(242, 282)}${box(282, 120, "pgvector", C.type)}${arrow(402, 442)}
  ${docs}
  <text x="${450 + 100}" y="${cy + 40}" text-anchor="middle" class="code" font-size="12" fill="${C.line}">top-5</text>
  ${arrow(650, 690)}${box(690, 90, "llm", C.fn, "llm")}${arrow(780, 820)}
  <text x="830" y="${cy + 5}" class="code ans" fill="${C.cmt}" font-size="14"># ✓ answered with 5 sources</text>`;
}

function network() {
  const W = 1200, H = 780;
  const inputs = ["Next.js", "React", "TypeScript", "Prisma", "PostgreSQL", "Node.js"];
  const layers = [[230, inputs.length], [370, 8], [510, 8], [650, 5], [760, 1]];
  const top = 200, bottom = 525;
  const nodes = layers.map(([x, n]) => Array.from({ length: n }, (_, i) => [x, top + ((bottom - top) * (i + 1)) / (n + 1)]));

  let edges = "", pulses = "";
  nodes.slice(0, -1).forEach((layer, l) =>
    layer.forEach(([x1, y1]) =>
      nodes[l + 1].forEach(([x2, y2]) => {
        const w = (0.08 + rnd() * 0.5).toFixed(2); // the "learned" weight this edge settles on
        edges += `<line x1="${x1}" y1="${y1.toFixed(1)}" x2="${x2}" y2="${y2.toFixed(1)}" style="--w:${w};stroke-opacity:${w};animation-delay:-${(rnd() * 0.4).toFixed(2)}s"/>`;
        if (rnd() < 0.3)
          pulses += `<line pathLength="100" x1="${x1}" y1="${y1.toFixed(1)}" x2="${x2}" y2="${y2.toFixed(1)}" style="animation-delay:${(l * 0.45 + rnd() * 0.3).toFixed(2)}s"/>`;
      })));
  const last = nodes.length - 1;
  const circles = nodes.flatMap((layer, l) => layer.map(([x, y]) =>
    `<circle class="n" cx="${x}" cy="${y.toFixed(1)}" r="${l === last ? 13 : 8}" style="animation-delay:${(l * 0.45).toFixed(2)}s"/><circle cx="${x}" cy="${y.toFixed(1)}" r="${l === last ? 4.5 : 3}" fill="${C.prop}"/>`)).join("");
  const inLabels = nodes[0].map(([x, y], i) => `<text x="${x - 20}" y="${(y + 5).toFixed(1)}" text-anchor="end" class="code" fill="${C.str}">"${inputs[i]}"</text>`).join("");
  const [ox, oy] = nodes[last][0];

  // Loss curve: noisy exponential decay.
  const px = 900, py = 240, pw = 250, ph = 150;
  const pts = Array.from({ length: 60 }, (_, i) => {
    const t = i / 59, val = Math.exp(-4 * t) * 0.92 + 0.05 + (rnd() - 0.5) * 0.06 * (1 - t);
    return `${(px + t * pw).toFixed(1)},${(py + ph - val * ph).toFixed(1)}`;
  });

  const style = `
    .e line{stroke:${C.kw};stroke-width:1.1}
    .p line{stroke:${C.fn};stroke-width:2.4;stroke-linecap:round;stroke-dasharray:0 100;opacity:0}
    .n{fill:${C.editor};stroke:${C.kw};stroke-width:2}
    .loss{fill:none;stroke:${C.varb};stroke-width:2.2;stroke-linejoin:round}
    @media (prefers-reduced-motion:no-preference){
      .e line{animation:learn ${T}s ease-out infinite}
      .p line{animation:pulse ${T / 3}s linear infinite}
      .n{animation:fire ${T / 3}s ease-in-out infinite backwards}
      .loss{stroke-dasharray:100;animation:draw ${T}s ease-out infinite}
      .bar{transform-box:fill-box;transform-origin:left;animation:fill ${T}s ease-out infinite}
      .done{animation:done ${T}s ease-out infinite}
      .doc{animation:doc ${T}s ease-out infinite backwards}
      .llm{animation:llm ${T}s ease-out infinite}
      .ans{animation:done ${T}s ease-out infinite}
    }
    .doc{fill:${C.side};stroke:${C.type}}
    .llm{fill:${C.side};stroke:${C.fn}}
    @keyframes learn{0%{stroke-opacity:.04}70%,92%{stroke-opacity:var(--w)}100%{stroke-opacity:.04}}
    @keyframes pulse{0%{stroke-dasharray:0 100;stroke-dashoffset:0;opacity:1}60%{stroke-dasharray:8 100;stroke-dashoffset:-92;opacity:1}61%,100%{opacity:0}}
    @keyframes fire{0%,100%{stroke-opacity:.5}15%{stroke-opacity:1}}
    @keyframes draw{0%{stroke-dashoffset:100}70%,100%{stroke-dashoffset:0}}
    @keyframes fill{0%{transform:scaleX(0)}70%,100%{transform:scaleX(1)}}
    @keyframes doc{0%,15%{stroke-opacity:.2}25%,95%{stroke-opacity:1}100%{stroke-opacity:.2}}
    @keyframes llm{0%,50%{stroke-opacity:.2}58%,95%{stroke-opacity:1}100%{stroke-opacity:.2}}
    @keyframes done{0%,72%{opacity:0}78%,95%{opacity:1}100%{opacity:0}}`;

  const body = `
  <!-- cell 1: train -->
  <text x="64" y="104" class="ln">[1]</text>
  <rect x="104" y="80" width="${W - 128}" height="88" fill="${C.side}" stroke="${C.title}"/>
  <rect x="104" y="80" width="3" height="88" fill="${C.status}"/>
  ${codeLine(122, 106, [v("model"), o(" = nn."), ty("Sequential"), o("("), o("nn."), ty("Linear"), o("("), nm("6"), o(", "), nm("8"), o(")"), o(", "), o("nn."), ty("ReLU"), o("()"), o(", "), o("nn."), ty("Linear"), o("("), nm("8"), o(", "), nm("8"), o(")"), o(", "), o("nn."), ty("ReLU"), o("()"), o(",")])}
  ${codeLine(122, 130, [o("                      "), o("nn."), ty("Linear"), o("("), nm("8"), o(", "), nm("5"), o(")"), o(", "), o("nn."), ty("ReLU"), o("()"), o(", "), o("nn."), ty("Linear"), o("("), nm("5"), o(", "), nm("1"), o(")"), o(")")])}
  ${codeLine(122, 154, [v("trainer"), o("."), f("fit"), o("("), v("model"), o(", "), v("problems"), o(", until="), s_("production"), o(")")])}
  <!-- cell output -->
  <g class="e">${edges}</g>
  <g class="p">${pulses}</g>
  ${circles}
  ${inLabels}
  <text x="${ox + 24}" y="${oy + 5}" class="code" fill="${C.type}">production</text>
  <text x="${px}" y="${py - 18}" class="code" fill="${C.ui}" font-size="13">loss</text>
  <line x1="${px}" y1="${py + ph}" x2="${px + pw}" y2="${py + ph}" stroke="${C.line}"/>
  <line x1="${px}" y1="${py}" x2="${px}" y2="${py + ph}" stroke="${C.line}"/>
  <polyline class="loss" pathLength="100" points="${pts.join(" ")}"/>
  <text x="${px}" y="${py + ph + 40}" class="code" fill="${C.ui}" font-size="13">epoch</text>
  <rect x="${px}" y="${py + ph + 52}" width="${pw}" height="6" fill="${C.title}"/>
  <rect class="bar" x="${px}" y="${py + ph + 52}" width="${pw}" height="6" fill="${C.type}"/>
  <text x="${px}" y="${py + ph + 88}" class="code done" fill="${C.cmt}" font-size="14"># ✓ converged · ready to ship</text>
  <!-- cell 2: RAG -->
  <text x="64" y="576" class="ln">[2]</text>
  <rect x="104" y="552" width="${W - 128}" height="88" fill="${C.side}" stroke="${C.title}"/>
  <rect x="104" y="552" width="3" height="88" fill="${C.status}"/>
  ${codeLine(122, 578, [v("store"), o(" = "), ty("PGVector"), o("("), f("embed"), o("("), s_("docs/"), o("))")])}
  ${codeLine(122, 602, [v("docs"), o(" = "), v("store"), o("."), f("search"), o("("), v("question"), o(", k="), nm("5"), o(")")])}
  ${codeLine(122, 626, [v("answer"), o(" = "), v("llm"), o("."), f("generate"), o("("), v("question"), o(", context="), v("docs"), o(")")])}
  ${ragOutput(700)}`;

  return window({
    w: W, h: H, tab: "train.ipynb", tabColor: C.fn, tabGlyph: "{ }", title: "train.ipynb — hrayr-dev",
    label: "VS Code-style notebook. Cell 1 trains a PyTorch network (6, 8, 8, 5, 1) whose inputs are Next.js, React, TypeScript, Prisma, PostgreSQL and Node.js toward one output, production, while its loss converges. Cell 2 runs a RAG pipeline: a question goes to pgvector, the top 5 documents are retrieved, and an LLM answers with 5 sources.",
    body, style, status: "Python 3 · kernel: full-stack-v1",
  });
}

function about() {
  const W = 1200;
  const lines = [
    [cm("// about.ts")],
    [k("const"), o(" "), v("hrayr"), o(" = {")],
    [o("  "), p("role"), o(": "), s_("Full Stack Engineer"), o(",")],
    [o("  "), p("loves"), o(": "), s_("hard problems"), o(",")],
    [o("  "), p("approach"), o(": [")],
    [o("    "), s_("take them apart"), o(",")],
    [o("    "), s_("find what really matters"), o(",")],
    [o("    "), s_("build the simplest solution that works"), o(",")],
    [o("  ],")],
    [o("  "), p("standards"), o(": ["), s_("clean"), o(", "), s_("tested"), o(", "), s_("made to last"), o("],")],
    [o("  "), p("ai"), o(": ["), s_("RAG pipelines"), o(", "), s_("embeddings & vector search"), o(", "), s_("LLM APIs & tool calling"), o(", "), s_("evals"), o("],")],
    [o("  "), p("pursuing"), o(": "), s_("Master's degree in Artificial Intelligence"), o(",")],
    [o("  "), p("stack"), o(": ["), s_("Next.js"), o(", "), s_("React"), o(", "), s_("TypeScript"), o(", "), s_("Tailwind"), o(", "), s_("Prisma"), o(", "), s_("PostgreSQL"), o(",")],
    [o("          "), s_("MySQL"), o(", "), s_("SQLite"), o(", "), s_("Node.js"), o(", "), s_("Three.js"), o(", "), s_("Figma"), o("],")],
    [o("};")],
    [],
    [ct("export default"), o(" "), v("hrayr"), o(";")],
    [],
  ];
  const y0 = 92, lh = 24, H = y0 + lines.length * lh + 22;
  const cursorLine = lines.length - 1;
  const body = lines.map((t, i) =>
    `<text x="96" y="${y0 + i * lh}" text-anchor="end" class="ln"${i === cursorLine ? ` style="fill:${C.ui}"` : ""}>${i + 1}</text>${t.length ? codeLine(116, y0 + i * lh, t) : ""}`).join("\n  ")
    + `\n  <rect x="48" y="${y0 + cursorLine * lh - 17}" width="${W - 48}" height="${lh}" fill="#ffffff" fill-opacity=".04"/>`
    + `\n  <rect class="cur" x="116" y="${y0 + cursorLine * lh - 15}" width="2" height="19" fill="#aeafad"/>`;
  const style = `@media (prefers-reduced-motion:no-preference){.cur{animation:blink 1.1s steps(1) infinite}}
    @keyframes blink{50%{opacity:0}}`;
  return window({
    w: W, h: H, tab: "about.ts", tabColor: "#519aba", tabGlyph: "TS", title: "about.ts — hrayr-dev",
    label: "About, as a TypeScript file: Hrayr is a Full Stack Engineer who loves hard problems. Approach: take them apart, find what really matters, build the simplest solution that works. Standards: clean, tested, made to last. AI: RAG pipelines, embeddings and vector search, LLM APIs and tool calling, evals. Pursuing a Master's degree in Artificial Intelligence. Stack: Next.js, React, TypeScript, Tailwind, Prisma, PostgreSQL, MySQL, SQLite, Node.js, Three.js, Figma.",
    body, style, status: `Ln ${cursorLine + 1}, Col 1   Spaces: 2   UTF-8   TypeScript`,
  });
}

writeFileSync("assets/network.svg", network());
writeFileSync("assets/about.svg", about());
