import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

// V8 offsets are UTF-16. The innermost range wins, including a called function
// nested inside a skipped block. Count each span once in UTF-8 source bytes.
export function coveredBytes(source, functions) {
  const ranges = functions.flatMap(f => f.ranges).sort((a, b) =>
    a.startOffset - b.startOffset || b.endOffset - a.endOffset || Number(Boolean(a.count)) - Number(Boolean(b.count)));
  const stack = [];
  let cursor = 0, bytes = 0;
  function advance(end) {
    if (stack.at(-1)?.count) bytes += Buffer.byteLength(source.slice(cursor, end));
    cursor = end;
  }
  for (const range of ranges) {
    while (stack.length && stack.at(-1).endOffset <= range.startOffset) {
      advance(stack.at(-1).endOffset);
      stack.pop();
    }
    assert.ok(range.endOffset <= (stack.at(-1)?.endOffset ?? source.length));
    advance(range.startOffset);
    stack.push(range);
  }
  while (stack.length) {
    advance(stack.at(-1).endOffset);
    stack.pop();
  }
  return bytes;
}

export async function metrics(tab) {
  const { metrics } = await tab.sendCdp('Performance.getMetrics');
  return Object.fromEntries(metrics.map(m => [m.name, m.value]));
}

export async function startMetrics(tab, profileOnly) {
  await tab.sendCdp('Performance.enable');
  if (profileOnly) {
    await tab.sendCdp('Profiler.enable');
    await tab.sendCdp('Profiler.startPreciseCoverage', { detailed: true, callCount: true });
  }
  return metrics(tab);
}

export async function captureCoverage(tab, url) {
  const { result } = await tab.sendCdp('Profiler.takePreciseCoverage');
  await tab.sendCdp('Profiler.stopPreciseCoverage');
  await tab.sendCdp('Debugger.enable');
  const chunks = [];
  for (const script of result) {
    if (!script.url.startsWith(url) || !new URL(script.url).pathname.endsWith('.js')) continue;
    const { scriptSource } = await tab.sendCdp('Debugger.getScriptSource', { scriptId: script.scriptId });
    const bytes = Buffer.byteLength(scriptSource);
    const used = coveredBytes(scriptSource, script.functions);
    chunks.push({ file: new URL(script.url).pathname.split('/').pop(), bytes,
      gzipBytes: gzipSync(scriptSource).length, usedBytes: used, unusedBytes: bytes - used,
      usedPct: +(100 * used / bytes).toFixed(2) });
  }
  assert.ok(chunks.length);
  return chunks;
}
