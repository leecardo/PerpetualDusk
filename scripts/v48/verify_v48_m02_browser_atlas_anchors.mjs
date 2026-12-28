import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const atlas = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/atlas-manifest.json'), 'utf8'));
const stageManifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/v4.8/V48_ASSET_STAGE_MANIFEST.json'), 'utf8'));
const posesB = stageManifest.sprites.filter(s => s.category === 'B');
assert.equal(atlas.totalSprites, 732);
assert.equal(posesB.length, 24);

const rows = Object.entries(atlas.banks).flatMap(([bank, entries]) =>
  Object.entries(entries).map(([key, { w, h }]) => {
    if (bank.endsWith('_stages') && /^[1-5]$/.test(key)) {
      return [bank, key, ...(bank === 'fc8_stages' ? [672, 268] : [864, 344])];
    }
    return [bank, key, w, h];
  }),
);
assert.equal(rows.length, 732);

async function browserVerify732AndPoseAnchors(allRows, poseRows, expectInline) {
  const sb = window.StageBridge;
  await sb.preloadNanoBananaAssets();
  const decodeErrors = [];
  for (let i = 0; i < allRows.length; i += 36) {
    await Promise.all(allRows.slice(i, i + 36).map(async ([bank, key, w, h]) => {
      const entry = sb.nanoBananaRaw?.[bank]?.[key];
      if (!entry) { decodeErrors.push([bank, key, 'missing']); return; }
      const img = new Image();
      img.src = entry.uri ?? entry;
      await img.decode();
      if (img.naturalWidth !== w || img.naturalHeight !== h || img.src.startsWith('data:') !== expectInline) {
        decodeErrors.push([bank, key, img.naturalWidth, img.naturalHeight]);
      }
    }));
  }
  const anchorErrors = [];
  for (const p of poseRows) {
    const poseEntry = sb.nanoBananaRaw[p.bank][p.key];
    const baseEntry = sb.nanoBananaRaw[p.bank][p.baseKey];
    const poseImg = new Image();
    const baseImg = new Image();
    poseImg.src = poseEntry.uri ?? poseEntry;
    baseImg.src = baseEntry.uri ?? baseEntry;
    await Promise.all([poseImg.decode(), baseImg.decode()]);
    if (poseImg.naturalWidth !== baseImg.naturalWidth || poseImg.naturalHeight !== baseImg.naturalHeight) {
      anchorErrors.push([p.bank, p.key, 'canvas_mismatch']);
      continue;
    }
    for (const scale of [1, 1.5]) {
      const cw = Math.round(p.w * scale);
      const ch = Math.round(p.h * scale);
      const cv = document.createElement('canvas');
      cv.width = cw;
      cv.height = ch;
      const ctx = cv.getContext('2d');
      const drawAtFoot = (img, fx, fy) => {
        ctx.clearRect(0, 0, cw, ch);
        const destFootX = Math.round(fx * scale);
        const destFootY = Math.round(fy * scale);
        ctx.drawImage(img, destFootX - Math.round(fx * scale), destFootY - Math.round(fy * scale), cw, ch);
        const data = ctx.getImageData(0, 0, cw, ch).data;
        let opaque = 0;
        for (let idx = 3; idx < data.length; idx += 4) if (data[idx] > 0) opaque++;
        return { destFootX, destFootY, opaque };
      };
      const rBase = drawAtFoot(baseImg, p.anchor.x, p.anchor.y);
      const rPose = drawAtFoot(poseImg, p.anchor.x + p.footOffsetPx.dx, p.anchor.y + p.footOffsetPx.dy);
      if (rBase.destFootX !== rPose.destFootX || rBase.destFootY !== rPose.destFootY || rBase.opaque <= 0 || rPose.opaque <= 0) {
        anchorErrors.push([p.bank, p.key, scale, rBase, rPose]);
      }
    }
  }
  const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
  return { decoded: allRows.length - decodeErrors.length, decodeErrors, anchorErrors, overflowPx };
}

async function checkTarget(url, width, height, checkPoses) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m02-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url, { width, height, mobile: width < 500 });
    await tab.waitFor('window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE"', 20000);
    const res = await tab.evalJs(`(${browserVerify732AndPoseAnchors})(${JSON.stringify(rows)}, ${JSON.stringify(checkPoses ? posesB : [])}, ${url.startsWith('file:')})`);
    assert.equal(res.decodeErrors.length, 0, `Decode failures at ${width}x${height}: ${JSON.stringify(res.decodeErrors.slice(0, 3))}`);
    assert.equal(res.anchorErrors.length, 0, `Anchor failures at ${width}x${height}: ${JSON.stringify(res.anchorErrors.slice(0, 3))}`);
    assert.equal(res.overflowPx, 0, `Horizontal overflow ${res.overflowPx}px at ${width}x${height}`);
    assert.deepEqual(tab.pageErrors, []);
    return res;
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

const origin = process.env.STATIC_DIST_ORIGIN;
const preview = origin ? null : await startVitePreviewServer(root, await getFreePort());
try {
  for (const [w, h] of [[1280, 800], [360, 800], [390, 844]]) {
    await checkTarget(origin || preview.url, w, h, w === 1280);
  }
  await checkTarget(pathToFileURL(path.join(root, 'dist-singlefile/index.html')).href, 1280, 800, true);
  console.log('[V4.8-M02 T12 Browser Atlas & 0px Foot-Anchor GREEN] 732/732 decoded on Web (3 viewports, 0px overflow) & Singlefile + 24 Class B poses verified at 1x/1.5x.');
} finally {
  await preview?.close();
}
