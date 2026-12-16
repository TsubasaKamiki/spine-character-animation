#!/usr/bin/env node
// 作者：miko.wu
// Evaluate visible motion of selected source pixels in a Spine 4.2 skeleton.
// Each probe is { name, id, point: [x,y], anchor: [x,y], bone, slot? }.
// Both pixel coordinates use the source document's top-left origin.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
let sp;
import { decodePNG } from './spine_render.js';

const require = createRequire(import.meta.url);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const round = x => Number(x.toFixed(3));
const difference = ([x, y], [u, v]) => [x - u, y - v];
const quad = [0, 1, 2, 2, 3, 0];
const usage = 'node scripts/measure-flex.mjs <骨架.json> <layers.json> <probes.json> <report.json> [动画名]';

// layers.json stores untrimmed document offsets. Blink attachments
// can be additional PNGs without a corresponding source-layer entry.
function textureLoader(file, layers) {
  assert(Array.isArray(layers) && layers.length, 'layers.json 需为含 path、left、top 的非空数组');
  const paths = new Map(layers.map(layer => [layer.path, layer]));
  assert(paths.size === layers.length, 'layers.json 中有重复的贴图标识');
  const cache = new Map();
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    assert(/^[a-zA-Z0-9_-]+$/.test(id), '贴图名不合法 ' + id);
    const bytes = fs.readFileSync(path.join(path.dirname(file), 'images', id + '.png'));
    const { w, h, data } = decodePNG(bytes);
    const alpha = (x, y) => x >= 0 && y >= 0 && x < w && y < h ? data[(x + y * w) * 4 + 3] / 255 : 0;
    const tex = { w, h, alpha, bounds: paths.get(id), hash: crypto.createHash('sha256').update(bytes).digest('hex') };
    cache.set(id, tex);
    return tex;
  }
  function attach(Type, name, id, sequence) {
    assert(!sequence, '不支持序列贴图 ' + id);
    const { w, h } = get(id), att = new Type(name, id);
    att.region = { u: 0, v: 0, u2: 1, v2: 1, width: w, height: h, originalWidth: w, originalHeight: h,
      offsetX: 0, offsetY: 0, degrees: 0 };
    return att;
  }
  return { get, attach };
}

// Use the same barycentric coordinates in both directions. A target source
// texel maps UV -> posed world. A foreground occluder maps world -> UV.
function locate(v, triangles, x, y) {
  for (let i = 0; i < triangles.length; i += 3) {
    const a = 2 * triangles[i], b = 2 * triangles[i + 1], c = 2 * triangles[i + 2];
    const ax = v[a], ay = v[a + 1], bx = v[b] - ax, by = v[b + 1] - ay;
    const cx = v[c] - ax, cy = v[c + 1] - ay, det = bx * cy - cx * by;
    if (Math.abs(det) < 1e-13) continue;
    const u = ((x - ax) * cy - (y - ay) * cx) / det;
    const w = (bx * (y - ay) - by * (x - ax)) / det;
    if (u >= -1e-7 && w >= -1e-7 && u + w <= 1 + 1e-7) return [a, b, c, 1 - u - w, u, w];
  }
}
function interpolate(v, [a, b, c, p, q, r]) {
  return [v[a] * p + v[b] * q + v[c] * r, v[a + 1] * p + v[b + 1] * q + v[c + 1] * r];
}
function posedImage(rig, slot, textures) {
  const att = slot.getAttachment();
  if (!att || !slot.bone.active) return;
  const mesh = att instanceof sp.MeshAttachment;
  assert(!(att instanceof sp.ClippingAttachment), '无法用透明度估计裁剪附件的遮挡');
  if (!mesh && !(att instanceof sp.RegionAttachment)) return;
  assert(slot.data.blendMode === 0, '遮挡估算仅适用于普通混合 ' + slot.data.name);
  const vertices = new Float64Array(mesh ? att.worldVerticesLength : 8);
  if (mesh) att.computeWorldVertices(slot, 0, vertices.length, vertices, 0, 2);
  else att.computeWorldVertices(slot, vertices, 0, 2);
  assert(vertices.every(Number.isFinite), '非有限坐标 ' + slot.data.name);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let j = 0; j < vertices.length; j += 2) {
    minX = Math.min(minX, vertices[j]); maxX = Math.max(maxX, vertices[j]);
    minY = Math.min(minY, vertices[j + 1]); maxY = Math.max(maxY, vertices[j + 1]);
  }
  return { slot: slot.data.name, att, tex: textures.get(att.path), vertices,
    uv: att.uvs, triangles: mesh ? att.triangles : quad,
    minX, minY, maxX, maxY, alpha: slot.color.a * att.color.a * rig.color.a };
}
function opacityAt(draw, x, y) {
  if (x < draw.minX || y < draw.minY || x > draw.maxX || y > draw.maxY) return 0;
  const hit = locate(draw.vertices, draw.triangles, x, y);
  if (!hit) return 0;
  const [u, v] = interpolate(draw.uv, hit), { w, h, alpha } = draw.tex;
  const tx = u * w - .5, ty = v * h - .5, i = Math.floor(tx), j = Math.floor(ty);
  const fx = tx - i, fy = ty - j;
  const row = y => alpha(i, y) * (1 - fx) + alpha(i + 1, y) * fx;
  return draw.alpha * (row(j) * (1 - fy) + row(j + 1) * fy);
}
function sourcePoint(draw, pixel, canvas) {
  const id = draw.att.path;
  assert(Array.isArray(pixel) && pixel.length === 2 && pixel.every(Number.isSafeInteger), '请输入原画布整数坐标 ' + id);
  const [x, y] = pixel, { bounds, w, h } = draw.tex;
  assert(bounds && Number.isFinite(bounds.left) && Number.isFinite(bounds.top), '原始图层缺少坐标 ' + id);
  const u = x - bounds.left, v = y - bounds.top, alpha = draw.tex.alpha(u, v);
  assert(alpha > .5, '请在透明度大于 50% 的原始像素上取点 ' + id + ' ' + pixel);
  const weights = locate(draw.uv, draw.triangles, (u + .5) / w, (v + .5) / h);
  assert(weights, '网格未覆盖采样点 ' + id + ' ' + pixel);
  const [px, py] = interpolate(draw.vertices, weights);
  assert(Math.hypot(px - (canvas.x + x + .5), py - (canvas.y + canvas.height - y - .5)) <= .5,
    '初始姿势没有还原像素坐标 ' + id + ' ' + pixel);
  return { weights, alpha, hash: draw.tex.hash };
}

// Remove translation and rotation only, preserving pixel scale and stretch.
function rotateBack([x, y], bone) {
  const length = Math.hypot(bone.a, bone.c);
  assert(length > 1e-9, '参考骨 X 轴长度为零，无法分离旋转');
  return [(x * bone.a + y * bone.c) / length, (-x * bone.c + y * bone.a) / length];
}
function sample(probe, draws, canvas, frame, time) {
  const { id, name, point, anchor, bone, slot } = probe;
  const i = draws.findIndex(d => d.att.path === id && (!slot || slot === d.slot));
  assert(i >= 0, '采样层不可用 ' + name + ' 帧 ' + frame);
  const draw = draws[i];
  if (frame < 0) {
    assert(slot || draws.filter(d => d.att.path === id).length === 1, '同图多插槽，请指定 slot ' + id);
    probe.target = sourcePoint(draw, point, canvas);
    probe.origin = sourcePoint(draw, anchor, canvas);
    probe.attachment = draw.att;
    probe.slot = draw.slot;
    return;
  }
  assert(probe.attachment === draw.att, '测点所在附件在动画中切换 ' + name);
  const xy = interpolate(draw.vertices, probe.target.weights), pivot = interpolate(draw.vertices, probe.origin.weights);
  const pose = probe.reference;
  assert(probe.reference.active, '参考骨未启用 ' + bone);
  const parentRelative = rotateBack(difference(xy, [pose.worldX, pose.worldY]), pose);
  const anchored = rotateBack(difference(xy, pivot), pose);
  const [x, y] = xy;
  let visibility = x < canvas.x || x >= canvas.x + canvas.width || y < canvas.y || y >= canvas.y + canvas.height ? 0 : draw.alpha * probe.target.alpha;
  for (let j = i + 1; j < draws.length && visibility; j++) visibility *= 1 - opacityAt(draws[j], x, y);
  probe.samples.push({ frame, time, xy, parentRelative, anchored, visibility });
}

function travel(rows, key) {
  let maximum = -1, frames, seconds;
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const dx = rows[i][key][0] - rows[j][key][0], dy = rows[i][key][1] - rows[j][key][1];
    const distance = dx * dx + dy * dy;
    if (distance <= maximum) continue;
    maximum = distance;
    frames = [rows[i].frame, rows[j].frame];
    seconds = [round(rows[i].time), round(rows[j].time)];
  }
  if (!frames) return null;
  if (Math.sqrt(maximum) < .0005) return { distancePx: 0, frames: null, seconds: null };
  return { distancePx: round(Math.sqrt(maximum)), frames, seconds };
}
function summarize({ name, id, slot, point, anchor, bone, target, samples }) {
  const visible = samples.filter(s => s.visibility >= .5);
  const steps = samples.slice(1).map((s, i) => difference(s.xy, samples[i].xy));
  return { name, id, slot, point, anchor, bone, alpha: target.alpha, textureHash: target.hash, visibleFrames: visible.length,
    meanEffectiveAlpha: round(samples.reduce((n, s) => n + s.visibility, 0) / samples.length),
    world: travel(samples, 'xy'), parentRelative: travel(samples, 'parentRelative'), anchored: travel(samples, 'anchored'),
    visibleWorld: travel(visible, 'xy'), visibleParentRelative: travel(visible, 'parentRelative'), visibleAnchored: travel(visible, 'anchored'),
    loopGap: round(Math.hypot(...difference(samples[0].xy, samples.at(-1).xy))),
    maxStepPx: round(Math.max(...steps.map(v => Math.hypot(...v)))),
    seamStepDifferencePx: round(Math.hypot(...difference(steps[0], steps.at(-1)))) };
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') return console.log(usage);
  assert(args.length === 4 || args.length === 5, usage);
  let runtime;
  try {
    runtime = require('@esotericsoftware/spine-core/package.json').version;
    sp = await import('@esotericsoftware/spine-core');
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' && error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    throw Error('缺少可选依赖 @esotericsoftware/spine-core 4.2。请查看 README.md 中的柔性摆幅测量说明。');
  }
  const [file, layersFile, probesFile, reportFile] = args.slice(0, 4).map(s => path.resolve(s));
  assert(/\.json$/i.test(reportFile), '报告文件应使用 .json');
  const layers = read(layersFile), doc = read(file), specs = read(probesFile);
  assert(/^4\.2\./.test(doc.skeleton?.spine) && /^4\.2\./.test(runtime), '需使用 Spine 4.2 骨架与运行库');
  assert(['images/', './images/'].includes(doc.skeleton.images), '骨架须使用同级 images/ 目录');
  assert(Array.isArray(specs) && specs.length, 'probes.json 应为非空测点数组');
  const { x = 0, y = 0, width, height } = doc.skeleton, canvas = { x, y, width, height };
  assert(Number.isFinite(x) && Number.isFinite(y) && Number.isSafeInteger(width) && width > 0 &&
    Number.isSafeInteger(height) && height > 0, '无效的原画布尺寸或原点');
  const textures = textureLoader(file, layers);
  const data = new sp.SkeletonJson({
    newMeshAttachment: (_s, n, id, seq) => textures.attach(sp.MeshAttachment, n, id, seq),
    newRegionAttachment: (_s, n, id, seq) => textures.attach(sp.RegionAttachment, n, id, seq),
    newClippingAttachment: (_s, n) => new sp.ClippingAttachment(n),
    newBoundingBoxAttachment: (_s, n) => new sp.BoundingBoxAttachment(n),
    newPathAttachment: (_s, n) => new sp.PathAttachment(n),
    newPointAttachment: (_s, n) => new sp.PointAttachment(n)
  }).readSkeletonData(doc);
  const animation = args[4] ?? (data.animations.length === 1 ? data.animations[0].name : 'idle');
  const rig = new sp.Skeleton(data), anim = data.findAnimation(animation);
  assert(anim && Number.isFinite(anim.duration) && anim.duration > 0, '缺少有效的动画 ' + animation);
  const skin = data.defaultSkin || data.skins[0];
  rig.setSkin(skin);
  const probes = specs.map(({ name, id, slot, point, anchor, bone }) => {
    assert(name && id && bone, '测点需指定 name、id 和 bone');
    const reference = rig.findBone(bone);
    assert(reference, '未找到参考骨 ' + bone);
    return { name, id, slot, point, anchor, bone, reference, samples: [] };
  });
  const frameCount = Math.max(1, Math.round(anim.duration * 30));
  assert(frameCount <= 3600, '动画长度超过此工具的 3600 帧上限');
  for (let frame = -1; frame <= frameCount; frame++) {
    const time = frame === frameCount ? anim.duration : frame / 30;
    rig.setToSetupPose();
    if (frame >= 0) anim.apply(rig, -1, time, false, null, 1, sp.MixBlend.setup, sp.MixDirection.mixIn);
    rig.updateWorldTransform(sp.Physics.none);
    const draws = Array.from(rig.drawOrder, slot => posedImage(rig, slot, textures)).filter(Boolean);
    for (const probe of probes) sample(probe, draws, canvas, frame, time);
  }
  const points = probes.map(summarize);
  const result = { file: path.basename(file), hash: hash(file), probesHash: hash(probesFile),
    layersHash: hash(layersFile), runtime, animation, skin: skin.name, duration: anim.duration, samples: frameCount + 1, fps: 30,
    pixels: [width, height], physicsSimulationVerified: false,
    method: '按源图像素中心用 UV 插值追踪，取最远两个时刻的直线距离，单位为原画布像素。parentRelative 消除参考骨平移和旋转，anchored 消除同层锚点平移和参考骨旋转。visible 系列只统计画布内扣除前景遮挡后有效不透明度至少 50% 的样本，少于两个有效样本返回 null。单点结果不代表整层。',
    points };
  fs.mkdirSync(path.dirname(reportFile), { recursive: true });
  fs.writeFileSync(reportFile, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.table(points.map(p => ({ 测点: p.name, 全程: p.world.distancePx, 可见: p.visibleWorld?.distancePx ?? '—',
    扣除父骨: p.parentRelative.distancePx, 扣除锚点: p.anchored.distancePx, 可见帧数: p.visibleFrames })));
}
main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
