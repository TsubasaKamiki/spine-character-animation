#!/usr/bin/env node
// 作者：miko.wu
'use strict';

// Equal key columns say nothing conclusive about phase (e.g. a baked wave).
// Compare only adjacent, explicitly named ribbon controls, in parent order.
function reviewRibbonTiming(bones, tracks, duration, at, note, epsilon) {
  const runs = new Map();
  for (const { name, parent } of bones) {
    const label = String(name).replace(/([a-z])([A-Z])/g, '$1_$2');
    if (!/(?:^|[^a-z])(?:ribbon|streamer)(?![a-z])|飘带/i.test(label)) continue;
    const keys = tracks[name]?.rotate;
    if (!Array.isArray(keys) || keys.length < 3) continue;
    let low = keys[0], high = keys[0];
    const times = [];
    for (const key of keys) {
      if ((key.value ?? 0) < (low.value ?? 0)) low = key;
      if ((key.value ?? 0) > (high.value ?? 0)) high = key;
      if (key.time > epsilon && key.time < duration - epsilon) times.push(key.time);
    }
    if (!times.length || (high.value ?? 0) - (low.value ?? 0) < 0.01) continue;
    const prev = runs.get(parent);
    const aligned = prev && times.length === prev.times.length &&
      times.every((t, i) => Math.abs(t - prev.times[i]) <= epsilon);
    const run = { start: name, count: 1, times, minAt: low.time ?? 0, maxAt: high.time ?? 0 };
    if (aligned) {
      prev.continues = true;
      run.start = prev.start;
      run.count = prev.count + 1;
      run.shifted = prev.shifted || Math.abs(run.minAt - prev.minAt) > epsilon || Math.abs(run.maxAt - prev.maxAt) > epsilon;
    }
    runs.set(name, run);
  }
  for (const [tip, run] of runs) {
    if (run.count < 3 || run.continues) continue;
    const phase = run.shifted ? '各节旋转键的极值时刻已有差异，可能已通过数值错相。' : '仅凭键位不能判定实际相位。';
    note('RIBBON_KEY_ALIGNMENT', at + '/' + run.start + '/rotate',
      run.start + ' 至 ' + tip + ' 的飘带旋转内键全部同列。' + phase + '请复核错帧和可见轮廓是否从挂点到末端依次换向。');
  }
}

// Read the finished Spine 4.2 skeleton, including generated depth and eye
// controls. This review never changes artwork, names, keys or export eligibility.
function reviewProduction(rig, { animation, frames, fps }) {
  const bones = rig.bones;
  const root = bones[0].name;
  const main = bones.some(b => b.name === 'Main' && b.parent === root);
  const totalBones = bones.length;
  const mesh = { vertices: 0, unreferencedVertices: 0, clippingAttachments: 0 };
  const report = {
    advisoryOnly: true, animation, root, main, totalBones, keyedBones: 0, rootKeys: 0,
    translationTracks: 0, missingEndpoints: 0, idleTranslationMismatches: 0,
    mesh, findingCount: 0, findings: [],
  };
  function note(code, path, message) {
    report.findingCount++;
    if (report.findings.length < 24) report.findings.push({ code, path, message });
  }
  if (!main) note('MAIN_MISSING', '/bones', '根骨下未找到 Main 总控。');
  else {
    // Spine stores parents before children. Report each misplaced branch once.
    const underMain = new Set(['Main']);
    for (const [index, bone] of bones.entries()) {
      if (underMain.has(bone.parent)) underMain.add(bone.name);
      if (bone.parent === root && bone.name !== 'Main')
        note('OUTSIDE_MAIN', '/bones/' + index, bone.name + ' 分支未归入 Main。');
    }
    for (const [index, slot] of (rig.slots || []).entries()) {
      if (!underMain.has(slot.bone)) note('SLOT_OUTSIDE_MAIN', '/slots/' + index, slot.name + ' 未归入 Main。');
    }
  }

  // The secondary-motion helper rounds seconds to four decimal places.
  const duration = frames / fps, tolerance = 0.0000501;
  const clip = rig.animations?.[animation];
  if (!clip) note('MISSING_ANIMATION', '/animations', '未找到指定动画。');
  for (const [name, tracks] of Object.entries(clip?.bones || {})) {
    let keyed = false;
    for (const [type, keys] of Object.entries(tracks)) {
      const path = '/animations/' + animation + '/bones/' + name + '/' + type;
      if (!Array.isArray(keys) || !keys.length) {
        note('EMPTY_TRACK', path, '空骨骼轨道，清理前复核。');
        continue;
      }
      keyed = true;
      if (name === root) {
        report.rootKeys += keys.length;
        note('ROOT_KEYS', path, '根骨上有动画键，整体运动应交给 Main 或下级控制骨。');
      }
      if (!['translate', 'translatex', 'translatey'].includes(type)) continue;
      report.translationTracks++;
      const first = keys[0], last = keys.at(-1);
      if (Math.abs(first.time ?? 0) > tolerance || Math.abs((last.time ?? 0) - duration) > tolerance) {
        report.missingEndpoints++;
        note('TRANSLATION_ENDPOINTS', path, '平移轨未同时覆盖 0 秒与片段末尾。');
      } else if (animation === 'idle') {
        // Combined keys set both components. Omitted values default to zero.
        const fields = type === 'translate' ? ['x', 'y'] : ['value'];
        if (fields.some(k => Math.abs((first[k] ?? 0) - (last[k] ?? 0)) > 1e-5)) {
          report.idleTranslationMismatches++;
          note('IDLE_TRANSLATION', path, '待机平移首尾值不一致，复查循环接缝。');
        }
      }
    }
    if (keyed) report.keyedBones++;
  }
  reviewRibbonTiming(bones, clip?.bones || {}, duration, '/animations/' + animation + '/bones', note, tolerance);
  for (const skin of rig.skins || []) {
    for (const [slot, attachments] of Object.entries(skin.attachments || {})) {
      for (const [name, a] of Object.entries(attachments)) {
        const path = '/skins/' + skin.name + '/attachments/' + slot + '/' + name;
        if (a.type === 'clipping') {
          mesh.clippingAttachments++;
          note('CLIPPING', path, '确认目标运行时支持裁剪，复查遮挡范围和层序。');
        }
        // 4.2 linked meshes inherit their parent's geometry.
        if (a.type !== 'mesh' || a.parent) continue;
        const count = (a.uvs?.length || 0) / 2;
        const unused = count - new Set(a.triangles || []).size;
        mesh.vertices += count;
        if (unused > 0) {
          mesh.unreferencedVertices += unused;
          note('UNUSED_VERTICES', path, unused + ' 个顶点未被三角形引用，复核权重和变形索引。');
        }
      }
    }
  }
  return report;
}

module.exports = { reviewProduction };

// The library accepts the planned duration. The CLI infers the clip length
// from the last key unless a planned frame count is supplied.
if (require.main === module) {
  const usage = 'node scripts/spine_production_review.js skeleton.json [动画名] [计划帧数] [帧率]';
  try {
    const [file, name, frameArg, fpsArg, ...rest] = process.argv.slice(2);
    if (file === '--help') {
      console.log(usage);
    } else {
      if (!file || rest.length) throw Error(usage);
      const { readJson, animDuration } = require('./spine_core');
      const rig = readJson(file);
      if (!/^4\.2(?:\.|$)/.test(rig.skeleton?.spine)) throw Error('本项制作检查仅适用于 Spine 4.2 JSON。');
      if (!rig.bones?.[0]?.name) throw Error('缺少根骨。');
      const clips = rig.animations || {};
      const names = Object.keys(clips);
      const animation = name ?? (names.length === 1 ? names[0] : 'idle');
      if (!Object.hasOwn(clips, animation)) throw Error('未找到动画 ' + animation);
      const fps = Number(fpsArg ?? rig.skeleton.fps ?? 30);
      const frames = frameArg === undefined ? Math.round(animDuration(clips[animation]) * fps) : Number(frameArg);
      if (!Number.isFinite(fps) || fps <= 0 || !Number.isSafeInteger(frames) || frames <= 0) {
        throw Error('需要正数帧率与正整数帧数。' + usage);
      }
      const report = reviewProduction(rig, { animation, frames, fps });
      console.log(JSON.stringify({ frames, fps, ...report }, null, 2));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
