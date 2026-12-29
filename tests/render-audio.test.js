import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderExplainer } from '../factory/shared/explainer-engine/core/render/render-video.mjs';

const skip = spawnSync('ffmpeg', ['-version']).status !== 0 && 'needs ffmpeg';
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', ...args]);

test('the picture sets the MP4 length with both short and long audio', { skip }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-audio-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'index.html');
  fs.writeFileSync(target, '<title>Test</title>');
  // Supply identical frames without needing a browser. Use the real encoder and muxer.
  const frame = ffmpeg('-f', 'lavfi', '-i', 'color=size=64x36', '-frames:v', '1', '-f', 'mjpeg', '-');
  const page = {
    goto() {},
    waitForFunction() {},
    evaluate: () => ({ duration: 3 }),
    screenshot: () => frame,
  };
  const browserInstance = { newContext: () => ({ newPage: () => page, close() {} }) };
  for (const seconds of [1, 5]) {
    const audioPath = path.join(dir, seconds + '.wav');
    const outMp4 = path.join(dir, seconds + '.mp4');
    ffmpeg('-f', 'lavfi', '-i', 'anullsrc', '-t', String(seconds), audioPath);
    await renderExplainer({ target, browserInstance, fps: 10, audioPath, outMp4 });
    const frames = ffmpeg('-i', outMp4, '-map', '0:v', '-f', 'framemd5', '-').toString();
    assert.equal(frames.split('\n').filter((line) => line.startsWith('0,')).length, 30);
    const samples = ffmpeg('-i', outMp4, '-map', '0:a', '-ac', '1', '-ar', '8000', '-f', 's16le', '-');
    assert.ok(Math.abs(samples.length / 16000 - 3) < 0.1);
  }
});
