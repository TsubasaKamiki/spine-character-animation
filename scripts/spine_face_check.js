#!/usr/bin/env node
// 作者：miko.wu
// Read-only measurements for flat, normal-blend, 8-bit RGB layer exports.
'use strict';
const fs = require('fs');
const { readPSD, layerRGBA } = require('./psd_layers');
const { decodePNG } = require('./spine_render');

function inspectLayers(psd, original, composite, previous, map) {
  const { width, height, layers } = psd;
  for (const image of [original, composite]) {
    if (image.w !== width || image.h !== height) throw Error('原图、合成图与 PSD 必须使用同一原画幅');
  }
  for (const doc of [psd, previous].filter(Boolean)) {
    if (doc.width !== width || doc.height !== height || doc.layers.length !== layers.length) throw Error('PSD 画幅或层数变动');
    if (doc.depth !== 8 || doc.mode !== 3 || doc.layers.some(l => l.undecoded || l.sectionType || l.hidden ||
        l.clipping || l.blend !== 'norm' || l.opacity !== 255 || l.chans.some(c => c.id < -1) ||
        l.left < 0 || l.top < 0 || l.right > width || l.bottom > height || !l.data[0] || !l.data[1] || !l.data[2])) {
      throw Error('仅支持原画幅内、可见且普通混合的 8 位 RGB 栅格图层，请用图像编辑器核查复杂 PSD');
    }
  }
  const assigned = new Set(), editable = new Set();
  function get(name, index, edit = false) {
    if (!map) {
      const matches = layers.filter(l => l.name === name);
      if (matches.length !== 1) throw Error('需要唯一图层「' + name + '」，可用 --map 指定图层编号');
      index = layers.indexOf(matches[0]);
    }
    if (!Number.isInteger(index) || !layers[index] || assigned.has(index)) throw Error('图层编号重复或无效：' + name);
    assigned.add(index);
    if (edit) editable.add(index);
    const layer = layers[index], bytes = layerRGBA(layer, psd.mode);
    if (!bytes || !bytes.some((v, i) => i % 4 === 3 && v)) throw Error('图层为空：' + name);
    const alpha = (x, y) => x < layer.left || x >= layer.right || y < layer.top || y >= layer.bottom ? 0 :
      bytes[((y - layer.top) * layer.width + x - layer.left) * 4 + 3];
    return { layer, bytes, alpha };
  }
  const head = get('头部底图（去五官）', map?.head);
  const results = {};
  for (const [side, label] of [['left', '画面左'], ['right', '画面右']]) {
    if (map && !map[side]) continue;
    const indices = map?.[side];
    const white = get(label + '眼 · 眼白', indices?.white);
    const iris = get(label + '眼 · 眼珠', indices?.iris);
    const lash = get(label + '眼 · 眼线与睫毛', indices?.lash);
    const glint = get(label + '眼 · 高光', indices?.glint, true);
    const blush = get(label + '侧腮红', indices?.blush, true);
    for (const [role, part, support] of [['glint', glint, iris], ['blush', blush, head]]) {
      const { layer, bytes } = part;
      let mass = 0, cx = 0, cy = 0, supported = 0, outsidePixels = 0, coversEye = 0, eyePixels = 0, error = 0, cyan = 0;
      for (let y = layer.top, i = 0; y < layer.bottom; y++) for (let x = layer.left; x < layer.right; x++, i += 4) {
        const a = bytes[i + 3];
        if (!a) continue;
        mass += a;
        cx += (x + .5) * a;
        cy += (y + .5) * a;
        if (support.alpha(x, y)) supported += a;
        else outsidePixels++;
        if (role === 'blush' && (white.alpha(x,y) || iris.alpha(x,y) || glint.alpha(x,y) || lash.alpha(x,y))) {
          coversEye += a;
          eyePixels++;
        }
        const pos = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) error += a * Math.abs(original.data[pos + c] - composite.data[pos + c]);
        const strength = Math.min(bytes[i+1], bytes[i+2]) - bytes[i];
        if (strength * a <= 4 * 255) continue;
        let sourceCyan = 0;
        for (let row = Math.max(0, y-3); row <= Math.min(height-1, y+3); row++) {
          for (let col = Math.max(0, x-3); col <= Math.min(width-1, x+3); col++) {
            const j = (row * width + col) * 4, rgb = original.data;
            if (rgb[j+3] >= 16) sourceCyan = Math.max(sourceCyan, Math.min(rgb[j+1], rgb[j+2]) - rgb[j]);
          }
        }
        if (strength > sourceCyan + 10) cyan++;
      }
      const round = value => Number(value.toFixed(4));
      results[role + '-' + side] = { center: [round(cx/mass), round(cy/mass)], support: round(supported/mass), outsidePixels,
        ...(role === 'blush' && { eyeOverlap: round(coversEye/mass), eyePixels }), rgbMAE: round(error/(3*mass)), cyan };
    }
  }
  if (!editable.size) throw Error('至少提供一侧面部图层编号');
  if (previous) {
    for (const [i, layer] of layers.entries()) {
      const old = previous.layers[i];
      if (layer.name !== old.name) throw Error('层名或层序变化：' + i);
      if (editable.has(i)) continue;
      if (['left','top','right','bottom'].some(k => layer[k] !== old[k]) ||
          !Buffer.from(layerRGBA(layer, psd.mode)).equals(layerRGBA(old, previous.mode))) {
        throw Error('保护图层发生变化：' + layer.name);
      }
    }
  }
  return { protectedLayers: previous ? layers.length - editable.size : null, results };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const m = args.indexOf('--map');
    const map = m < 0 ? undefined : JSON.parse(fs.readFileSync(args.splice(m, 2)[1], 'utf8').replace(/^\uFEFF/, ''));
    if (args.length < 3 || args.length > 4 || map === null) {
      throw Error('node scripts/spine_face_check.js current.psd source.png composite.png [previous.psd] [--map roles.json]');
    }
    const [current, source, composite, previous] = args;
    const report = inspectLayers(readPSD(current), decodePNG(fs.readFileSync(source)), decodePNG(fs.readFileSync(composite)),
      previous && readPSD(previous), map);
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { inspectLayers };
