import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomizeRCBD, randomizeFactorial } from "../skills/yam-continuous-cropping/scripts/lib/stats.mjs";

const edgePath = process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = Number(process.env.CDP_PORT || 9223);
const outDir = path.resolve(".tmp/browser-smoke");
const profile = path.join(outDir, "edge-profile");
const screenshotDir = path.join(outDir, "shots");
fs.mkdirSync(screenshotDir, { recursive: true });
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173";
const edge = spawn(edgePath, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run",
  "--remote-debugging-port=" + port, "--remote-allow-origins=*",
  "--user-data-dir=" + profile, "--window-size=1440,1000", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitForEndpoint() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        const pages = await response.json();
        const page = pages.find((item) => item.type === "page");
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(150);
  }
  throw new Error("Edge remote debugging endpoint did not start");
}

const wsUrl = await waitForEndpoint();
const socket = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let messageId = 0;
const pending = new Map();
const exceptions = [];
const consoleErrors = [];
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(`${message.error.message}: ${JSON.stringify(message.error.data ?? "")}`));
    else resolve(message.result);
    return;
  }
  if (message.method === "Runtime.exceptionThrown") {
    exceptions.push(message.params.exceptionDetails.text + " " + (message.params.exceptionDetails.exception?.description ?? ""));
  }
  if (message.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(message.params.type)) {
    consoleErrors.push(message.params.type + ": " + message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" "));
  }
});

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++messageId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text + " " + (result.exceptionDetails.exception?.description ?? ""));
  }
  return result.result.value;
}

async function screenshot(name, options = {}) {
  const result = await send("Page.captureScreenshot", { format: "png", fromSurface: true, ...options });
  fs.writeFileSync(path.join(screenshotDir, name), Buffer.from(result.data, "base64"));
}

const results = [];
const check = (name, condition, detail = "") => {
  results.push({ name, pass: Boolean(condition), detail });
  if (!condition) console.error("FAIL:", name, detail);
  else console.log("PASS:", name, detail);
};

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${baseUrl}/` });
  for (let i = 0; i < 40; i += 1) {
    const ready = await evaluate("document.readyState === 'complete' && document.querySelectorAll('.mini-card').length === 6");
    if (ready) break;
    await sleep(150);
  }
  await sleep(500);

  const initial = await evaluate(`(() => ({
    miniCards: document.querySelectorAll('.mini-card').length,
    chartErrors: document.querySelectorAll('.chart-error').length,
    heatCells: document.querySelectorAll('.heatmap-cell').length,
    sensItems: document.querySelectorAll('.sensitivity-item').length,
    plotTiles: document.querySelectorAll('.plot-tile').length,
    qc: document.getElementById('qc-text').textContent,
    powerB4: document.getElementById('power-b4').textContent,
    powerNeeded: document.getElementById('power-needed').textContent,
    roadmap: document.getElementById('roadmap-panel').textContent.slice(0, 40),
    landExtra: document.getElementById('extra-output').textContent,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))()`);
  check("initial render counts", initial.miniCards === 6 && initial.heatCells === 44 && initial.sensItems === 4 && initial.plotTiles === 12, JSON.stringify(initial));
  check("no render errors", initial.chartErrors === 0 && initial.qc === "QC 通过", `qc=${initial.qc}`);
  check("initial power defaults", initial.powerB4 === "50.4%" && initial.powerNeeded === "7 个区组", `${initial.powerNeeded} / ${initial.powerB4}`);
  check("initial land calculator", initial.landExtra === "1,067 吨", initial.landExtra);
  check("desktop no horizontal overflow", initial.scrollWidth <= initial.innerWidth + 1, `${initial.scrollWidth}/${initial.innerWidth}`);

  // Heatmap toggle
  const heatChange = await evaluate(`(() => {
    const before = document.querySelector('.heatmap-cell').style.backgroundColor;
    document.querySelector('[data-heat-mode="normalized"]').click();
    const after = document.querySelector('.heatmap-cell').style.backgroundColor;
    const pressed = document.querySelector('[data-heat-mode="normalized"]').getAttribute('aria-pressed');
    return { before, after, pressed, cells: document.querySelectorAll('.heatmap-cell').length };
  })()`);
  check("heatmap mode toggle re-renders colors", heatChange.before !== heatChange.after && heatChange.pressed === "true" && heatChange.cells === 44, JSON.stringify(heatChange));

  // Roadmap tabs
  const roadmap = await evaluate(`(() => {
    document.querySelector('[data-stage="year2"]').click();
    const panel = document.getElementById('roadmap-panel').textContent;
    const selected = document.querySelector('[data-stage="year2"]').getAttribute('aria-selected');
    document.querySelector('[data-stage="year1"]').click();
    return { selected, hasFactorD: panel.includes('因子 D'), panelLen: panel.length };
  })()`);
  check("roadmap tab switches content", roadmap.selected === "true" && roadmap.hasFactorD && roadmap.panelLen > 100, JSON.stringify(roadmap));

  // Land calculator
  const land = await evaluate(`(() => {
    const base = document.getElementById('land-base');
    const fallow = document.getElementById('target-fallow');
    base.value = '500'; base.dispatchEvent(new Event('input', { bubbles: true }));
    fallow.value = '3'; fallow.dispatchEvent(new Event('input', { bubbles: true }));
    const out = {
      trad: document.getElementById('traditional-active').textContent,
      target: document.getElementById('target-active').textContent,
      extra: document.getElementById('extra-area').textContent,
      tonnes: document.getElementById('extra-output').textContent,
    };
    base.value = '1000'; base.dispatchEvent(new Event('input', { bubbles: true }));
    fallow.value = '1.5'; fallow.dispatchEvent(new Event('input', { bubbles: true }));
    return out;
  })()`);
  check("land turnover math", land.trad === "67 亩 / 年" && land.target === "125 亩 / 年" && land.extra === "58 亩" && land.tonnes === "233 吨", JSON.stringify(land));

  // Power selections
  const power = await evaluate(`(() => {
    const design = document.getElementById('power-design');
    design.value = 'year2I'; design.dispatchEvent(new Event('change', { bubbles: true }));
    const interaction = {
      needed: document.getElementById('power-needed').textContent,
      b4: document.getElementById('power-b4').textContent,
      interp: document.getElementById('power-interpretation').textContent,
    };
    design.value = 'year2M'; design.dispatchEvent(new Event('change', { bubbles: true }));
    const inoculant = {
      needed: document.getElementById('power-needed').textContent,
      b4: document.getElementById('power-b4').textContent,
      b5: document.getElementById('power-b5').textContent,
    };
    const cv = document.getElementById('power-cv');
    cv.value = '0.25'; cv.dispatchEvent(new Event('change', { bubbles: true }));
    const highCv = { needed: document.getElementById('power-needed').textContent, b4: document.getElementById('power-b4').textContent };
    cv.value = '0.15'; cv.dispatchEvent(new Event('change', { bubbles: true }));
    design.value = 'year1'; design.dispatchEvent(new Event('change', { bubbles: true }));
    return { interaction, inoculant, highCv };
  })()`);
  check("power interaction scenario", power.interaction.needed === "> 8 个区组" && power.interaction.b4 === "9.0%" && power.interaction.interp.includes("探索性"), JSON.stringify(power.interaction));
  check("power inoculant scenario", power.inoculant.needed === "5 个区组" && power.inoculant.b4 === "68.7%" && power.inoculant.b5 === "82.2%", JSON.stringify(power.inoculant));
  check("power CV sensitivity", power.highCv.needed !== "5 个区组", JSON.stringify(power.highCv));

  // Layout deterministic check year1 seed 777
  const layoutYear1 = await evaluate(`(() => {
    document.querySelector('[data-layout-design="year1"]').click();
    const seed = document.getElementById('layout-seed');
    seed.value = '777'; seed.dispatchEvent(new Event('change', { bubbles: true }));
    return Array.from(document.querySelectorAll('#layout-grid .plot-tile')).map((tile) => ({ id: tile.querySelector('.plot-id').textContent, code: tile.querySelector('.plot-code').textContent }));
  })()`);
  const expectedYear1 = randomizeRCBD(["V", "U", "S"], 4, 777).map((row) => ({ id: row.plotId, code: row.treatment }));
  check("year1 seeded layout matches Node stats", JSON.stringify(layoutYear1) === JSON.stringify(expectedYear1), JSON.stringify(layoutYear1.slice(0, 3)));

  // Layout deterministic check year2 seed 888
  const layoutYear2 = await evaluate(`(() => {
    document.querySelector('[data-layout-design="year2"]').click();
    const seed = document.getElementById('layout-seed');
    seed.value = '888'; seed.dispatchEvent(new Event('change', { bubbles: true }));
    return Array.from(document.querySelectorAll('#layout-grid .plot-tile')).map((tile) => ({ id: tile.querySelector('.plot-id').textContent, code: tile.querySelector('.plot-code').textContent }));
  })()`);
  const cells = [
    { disinfection: "D0", inoculant: "M0" }, { disinfection: "D0", inoculant: "M1" }, { disinfection: "D0", inoculant: "M2" },
    { disinfection: "D1", inoculant: "M0" }, { disinfection: "D1", inoculant: "M1" }, { disinfection: "D1", inoculant: "M2" },
  ];
  const expectedYear2 = randomizeFactorial(cells, 4, 888).map((row) => ({ id: row.plotId, code: row.cell }));
  check("year2 seeded factorial layout matches Node stats", layoutYear2.length === 24 && JSON.stringify(layoutYear2) === JSON.stringify(expectedYear2), JSON.stringify(layoutYear2.slice(0, 2)));

  // Reset UI to defaults before screenshots
  await evaluate(`(() => {
    document.querySelector('[data-layout-design="year1"]').click();
    const seed = document.getElementById('layout-seed');
    seed.value = '20261216'; seed.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('[data-heat-mode="raw"]').click();
    document.querySelector('[data-stage="year1"]').click();
    const design = document.getElementById('power-design'); design.value = 'year1'; design.dispatchEvent(new Event('change', { bubbles: true }));
    const cv = document.getElementById('power-cv'); cv.value = '0.15'; cv.dispatchEvent(new Event('change', { bubbles: true }));
    const lift = document.getElementById('power-lift'); lift.value = '0.30'; lift.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelectorAll('.reveal').forEach((node) => node.classList.add('is-visible'));
    window.scrollTo(0, 0);
  })()`);
  await sleep(600);

  // Full page capture at half scale
  const metrics = await send("Page.getLayoutMetrics");
  const content = metrics.cssContentSize ?? metrics.contentSize;
  await screenshot("full-page.png", { captureBeyondViewport: true, clip: { x: 0, y: 0, width: content.width, height: content.height, scale: 0.55 } });
  console.log("Full page size:", content.width, content.height);

  // Section viewport screenshots
  const anchors = ["evidence", "trichoderma", "roadmap", "design", "power", "workflow", "sources"];
  for (const anchor of anchors) {
    await evaluate(`(() => { const el = document.getElementById('${anchor}'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 78, behavior: 'instant' }); })()`);
    await sleep(300);
    await screenshot(`section-${anchor}.png`);
  }

  // Mobile layout checks
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Page.reload", { ignoreCache: true });
  for (let i = 0; i < 40; i += 1) {
    const ready = await evaluate("document.readyState === 'complete' && document.querySelectorAll('.mini-card').length === 6");
    if (ready) break;
    await sleep(150);
  }
  await sleep(500);
  const mobile = await evaluate(`(() => {
    document.querySelectorAll('.reveal').forEach((node) => node.classList.add('is-visible'));
    const toggle = document.querySelector('.nav-toggle');
    const style = getComputedStyle(toggle);
    toggle.click();
    const open = document.getElementById('site-nav').classList.contains('is-open');
    const navStyle = getComputedStyle(document.getElementById('site-nav'));
    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      toggleDisplay: style.display,
      open,
      navDisplay: navStyle.display,
      h1Size: getComputedStyle(document.getElementById('hero-title')).fontSize,
      h1Height: document.getElementById('hero-title').getBoundingClientRect().height,
    };
  })()`);
  check("mobile nav toggle works", mobile.toggleDisplay !== "none" && mobile.open && mobile.navDisplay !== "none", JSON.stringify(mobile));
  check("mobile no horizontal overflow", mobile.scrollWidth <= mobile.innerWidth + 1, `${mobile.scrollWidth}/${mobile.innerWidth}`);
  await screenshot("mobile-top.png");

  check("no uncaught exceptions", exceptions.length === 0, exceptions.join(" | "));
  check("no console errors", consoleErrors.length === 0, consoleErrors.join(" | "));

  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify({ results, exceptions, consoleErrors, initial, mobile }, null, 2));
  const failed = results.filter((item) => !item.pass);
  console.log(`SUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
} finally {
  try { socket.close(); } catch {}
  try { edge.kill(); } catch {}
  await sleep(250);
}
