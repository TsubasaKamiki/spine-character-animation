# 让飘带跟上角色的动作

在技能目录运行以下命令。练习只用[通用骨架](rig.json)，输出放在 `out/demo/`。骨架没有贴图，先用运动报告看变化。实际使用时再用带图集的工程复核轮廓和遮挡。

## 练习一　改变节间延迟

让角色在 120 帧内呼吸两次，胸口的一条飘带随身体摆动。先让三节同时换向，再让每节晚 8 帧。两次运行只有 `lag` 和输出文件名不同。

```sh
node scripts/spine_gen_secondary.js examples/rig.json out/demo/sync.json --anim idle --frames 120 --fps 30 --breath hip ty=-4 --sway chest rot=3 phase=6 --chain ribbon_01,ribbon_02,ribbon_03 kind=ribbon cycles=2 lag=0 growth=2 tip=20
node scripts/spine_gen_secondary.js examples/rig.json out/demo/follow.json --anim idle --frames 120 --fps 30 --breath hip ty=-4 --sway chest rot=3 phase=6 --chain ribbon_01,ribbon_02,ribbon_03 kind=ribbon cycles=2 lag=8 growth=2 tip=20
node scripts/spine_render.js out/demo/sync.json x --motion
node scripts/spine_render.js out/demo/follow.json x --motion
```

每次往返持续 `120 ÷ 2 = 60` 帧。末节的峰峰角为 20°，每节比上一节大一倍，三节的峰峰角依次是 5°、10°、20°。

在两个文件的 `animations.idle.bones` 中查看 `ribbon_01`、`ribbon_02`、`ribbon_03` 的 `rotate` 轨道。找同一轮里各节角度最大的键。第一版同时到达峰值，第二版相邻两节相隔 8 帧，末节比根节晚 16 帧。对照两份运动报告里的末端位移。父骨旋转也会改变末端位置，所以判断延迟时要看局部角度。

## 练习二　叠加一次点头

保留第二版的呼吸和飘带，在第 30 帧让头部开始点动，用 50 帧完成。将结果另存，方便和原动作比较。

```sh
node scripts/spine_gen_secondary.js out/demo/follow.json out/demo/follow-nod.json --anim idle --frames 120 --fps 30 --beat head at=30 len=50 rot=-8
node scripts/spine_convert.js out/demo/follow-nod.json --check
node scripts/spine_lint.js out/demo/follow-nod.json
node scripts/spine_production_review.js out/demo/follow-nod.json idle 120 30
```

比较两个文件。髋部、胸口和飘带原有的时间轴应保持相同。`head` 在第 30 帧开始预备，第 80 帧回到待机角度。第 120 帧和第 0 帧应能顺畅衔接。若换到自己的角色后动作方向相反，先检查头骨的局部坐标轴，再调整 `rot` 的正负。

## 换到分层 PSD 后怎样排查

| 现象 | 先检查 | 调整后如何验证 |
| --- | --- | --- |
| 脚底固定，呼吸时膝盖突然跳动 | 逐帧看腿是否在伸直与弯曲之间切换 | 保留脚底目标，降低骨盆让膝盖预弯，再看呼吸最高点。见[建骨与 IK](../references/01-rigging.md) |
| 睁眼瞬间只见眼白 | 比较眼睑打开和瞳孔附件恢复的时刻 | 让眼白与瞳孔共用开合节奏，逐帧看睁眼过程。见[眨眼](../references/04-blink-face.md) |
| 加转向后原动作变小 | 暂时将新转向控制骨的动画位移归零 | 对照重绑前后的世界顶点，再启用转向检查近远层。见[深度与伪 3D](../references/11-depth-pseudo3d.md) |
| 飘带角度在变化，画面里却看不出摆动 | 查看末端像素是否被遮挡，核对挂点与权重 | 在可见的中段和末端设测点，比较扣除父骨后的行程。见[柔性测量](../references/flexible-motion.md) |
