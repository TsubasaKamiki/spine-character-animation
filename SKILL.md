---
name: spine-character-animation
description: 从已分层的 PSD 或 PSB 制作 Spine 角色动画。按自然语言描述编排单次动作、连续表演或循环，如挥手、点头、鞠躬、举杯和待机呼吸。支持建骨、网格蒙皮、眨眼、毛发飘带、道具互动、转面视差和软体回弹。也可检查、修改、预览和转换 Spine 3.7 至 4.3 的常见骨骼 JSON。
license: MIT
metadata:
  author: miko.wu
---

# Spine 角色动画

作者：miko.wu

从**已分层的 PSD** 开始，用现有部件建骨、绑定、制作动作并检查播放效果。保留源文件、画布、图层像素、层序与偏移。直接使用已有图层，缺少独立部件时优先尝试现有网格形变或附件切换。无法表现的动作注明限制，继续完成其余动画。

新工程按 **Spine 4.2.43、30 fps** 制作，用户指定的版本、动作和力度优先。已有骨架直接进入[检查与转换](#已有-spine-json-的检查与转换)，修改时保留原有版本、动画名和非目标通道。

以下命令中的 `scripts/` 相对于技能目录，素材和输出路径相对于工作目录。实际执行时定位技能脚本，使用独立输出目录，批处理按作品分开。基础工具只需 Node.js，安装与示例见 [README](README.md)。

## 按描述编排动作

先提取动作顺序、方向、力度、次数、时长和结束姿势。把主要姿势排到时间线上，再补眨眼、头发和衣摆的跟随。以用户描述为准，只有要求待机时才套用待机示例的节奏。已有动画只改指定部分。

例如“3 秒内抬手挥两下，点头后放下手”可新建 `wave`。按 30 fps，第 0–15 帧抬手，第 15–45 帧完成两次挥动，第 45–60 帧点头，第 60–90 帧放下手。检查手腕轨迹、挥动次数和脚底是否稳定。按实际骨骼写主动作关键帧，短促且回到原位的动作可用 `--beat`，需要停在新姿势时保留目标末键。

单次动作检查结束姿势和停留时间，预览时关闭循环。循环动作检查首尾姿势与速度是否衔接。交付时说明动画名和建议的播放方式。

## 从分层 PSD 到动画

### 1. 读取现有图层

```sh
node scripts/psd_layers.js art.psd --rig-input out --sheet out/parts
```

脚本按从后到前的顺序将可见像素层导出到 `out/images/`，生成 `out/layers.json` 和图层总览。核对画布大小、图层编号、绘制顺序与固定挂点。若同一文件有多名角色或参考层，先运行 `node scripts/psd_layers.js art.psd` 查看编号，再用 `--select` 选取目标。已有图层清单和配套 PNG 时直接复用。

### 2. 定位关节并绑定

人形角色可用以下命令生成定位模板。

```sh
node scripts/spine_rig_from_layers.js --template humanoid > out/landmarks.json
```

1. 根据原画校准 `landmarks.json` 中的画布宽高与 25 个模板定位点。图像坐标向下为正，左右按角色自身判断。把转轴放在实际关节中心，脊柱从骨盆向上建，五官用头骨下的点骨。非人型按实际结构配置。
2. 按[制作层级](references/production.md)设置 `"explicitParents": true`。在定位点中加入静止的 `Main`，父骨为 `root`。将角色、支撑和背景各自的顶层骨挂在 `Main` 下。根骨与 `Main` 保持静止，角色运动放在下级控制骨。
3. 将 `out/layers.json` 中每个部件与实际控制骨对应，必要时补上 `bone` 字段。保留原坐标，沿毛发和飘带走向设置连续子骨。字段见[定位与绑定](references/01-rigging.md)。

```sh
node scripts/spine_rig_from_layers.js out/landmarks.json out/layers.json out/rig.json --spine-version 4.2.43
node scripts/spine_inspect.js out/rig.json --tree
```

脚本同时生成 `out/rig.atlas`。对照 PSD 检查初始姿态、透明边界、细小区域覆盖和关节权重，确认图层跟随正确的骨骼。

### 3. 生成动作并预览

下面的待机示例使用上一步的 `out/rig.json` 和人形模板骨名。按实际骨骼、身体比例和目标动作更换参数。生成器会替换同一动画中同骨骼的同类时间轴，输出时使用新文件名。

```sh
node scripts/spine_gen_secondary.js out/rig.json out/idle.json --anim idle --frames 160 --fps 30 --breath body ty=-4 --sway waist rot=2 phase=5 --sway head rot=4 phase=15
node scripts/spine_convert.js out/idle.json --check
node scripts/spine_lint.js out/idle.json
node scripts/spine_render.js out/idle.json out/review --atlas out/rig.atlas --anim idle --sheet
```

查看 `out/review_sheet.png`，复核重心起伏、关节衔接、遮挡和循环接缝。需要调整时只改相关骨骼、权重或时间轴。

## 待机和跟随动作的参数

以 30 fps 为例，以下数值可作为新动作的起点。按设计、身高、关节方向、原有节奏和预览尺寸调整。

| 部位 | 起点 | 画面检查 |
| --- | --- | --- |
| 主体 | 160 帧循环，2 次 80 帧呼吸，常用缓动 `(0.25, 0, 0.75, 1)` | 髋部上下约身高 0.4%–0.7%，保持根骨稳定 |
| 躯干 | 髋、腰、胸、头依次延迟约 0、5、10、15 帧 | 幅度从躯干向头部递增，脚底和坐具不漂移 |
| 链条 | 每节约延迟周期的 1/8，振幅逐节增加 | 独立发束可错相，互相叠压的布料保持同步，宽布料沿宽度布多条链 |
| 末节 | 刘海约 20°，后发 33°，飘带 24°，裙摆 13° | `tip` 是末节峰峰值，`amp` 是根节峰峰值，优先用 `kind` 预设 |
| 眨眼 | 闭合 2–4 帧，保持 2–4 帧，睁开 3–5 帧，常见总长 7–10 帧 | 沿可见像素确定的眼睑方向闭合，眼白与瞳孔用相同节奏，睫毛避免拉伸 |

- 同一动作可组合 `--breath`、`--sway`、`--chain`、`--float` 和 `--blink`。有眼睑网格时可用 `--blink eyeL mode=deform lid=lash_L,lid_L inner=white_L,pupil_L at=100`，插槽名按实际工程填写。另有闭眼绘图时可切换附件。
- 需要单次表演时，在基础动作之后用 `--beat` 叠加预备、动作、过冲与回落。烟雾、水流用 `--wave` 与 `--alpha` 控制，独立粒子用 `--drift` 并在不可见时重置。参数见 [生成器头部说明](scripts/spine_gen_secondary.js)。
- 持物挂在手或前臂下。固定接触点使用稳定的 IK 目标，支撑腿保留预弯。漂浮物独立挂载，避免随身体同步摆动。

### 柔性链的转向与复核

把系点挂在实际受力的手腕、袖缘或肩部，沿布带弧线放置转轴与权重。禁止用根节额外平移拉动整条飘带。先让主体换向，再让自由端沿原方向继续运动并回摆。以 128 帧内完成两次往返为例，每次 64 帧。三节飘带依次延迟 0、8、16 帧，峰峰角依次为 5°、10°、20°。

在最终展示尺寸观察中段与末端。逐条检查同向角度峰值、接缝长度和扣除父骨后的行程。密集键对齐时也要核对实际换向。若末端不动，先查图层归属和权重。碰边、穿插或开缝时先修局部，保留其他部位的幅度。

- Spine 4.2 的制作检查可运行 `node scripts/spine_production_review.js out/idle.json idle 160 30`，按实际工程替换动画名、计划帧数和帧率。它会提示 Main 层级、根键、空轨道、平移端点、连续三节飘带内键同列、未引用顶点和裁剪。报告只作提示。
- 有原画布偏移、图层 PNG 和测点时，用[柔性测量](references/flexible-motion.md)复核可见行程。该工具需要额外的 Spine 4.2 运行库，安装见 [README](README.md)。它会逐帧采样并扣除遮挡。物理模拟和最终画面仍需单独验证。

### 按需启用的控制

**深度转面**　按 [11](references/11-depth-pseudo3d.md) 准备与完整角色对齐的白近黑远深度图和配置。不要用原画亮度推断深度。`node scripts/spine_depth_weights.js in.json depth-recipe.json out/rig.json` 负责绑定，不生成深度或动作。默认近侧权重 `0.10D`，远侧权重 `0.03(1-D)`，原权重按比例保留。区分蒙皮权重和约束 mix，保留固定接触与刚性部件。给实际控制骨写闭合曲线，比较启用和关闭控制后的可见视差。重绑已有动画时同步检查 deform 和原动作。

**软体回弹**　按 [10](references/10-soft-volume.md) 设置控制骨与共享权重，保持刚性部件独立。`node scripts/spine_soft_volume.js in.json recipe.json out/soft.json` 只写已有控制骨的曲线。对照形变前后轮廓、外缘和连接处的世界坐标，检查挤压、错峰和回弹。

## 已有 Spine JSON 的检查与转换

```sh
node scripts/spine_inspect.js character.json --tree
node scripts/spine_convert.js character.json --check
node scripts/spine_lint.js character.json
node scripts/spine_render.js character.json x --motion --anim idle
```

- 读 `skeleton.spine` 和实际动画名。把 `idle` 换成目标动画。目录有多个 JSON 时直接指定文件。`--motion` 和 `--bones --frame 40` 输出文本，不需要贴图。
- 有图集时先确认输出目录已存在，用 `node scripts/spine_render.js character.json review --sheet` 生成合成审查板。用 `--parts` 查看部件编号与插槽映射，必要时用 `--frame`、`--strip` 或 `--crop` 复查局部。同目录有多个图集时用 `--atlas character.atlas` 指定。
- 查看循环首尾、动作极值和接缝前后的连续帧。对照脚底、手部与道具的世界位置。单独的场景、道具或特效可用 `node scripts/spine_lint.js character.json --kind fx`，避免套用人体检查。
- 通用建骨脚本省略版本参数时输出 `3.8.99`。按本指南新建时显式指定 `4.2.43`，修改已有工程时保留原版本。跨版本用 `node scripts/spine_convert.js character.json out/converted.json --spine-version 4.2`。转换器支持 3.7、3.8、4.0、4.1、4.2、4.3 的常用结构，`latest` 固定为 4.3.26。遇到无法等价表达的特性时保留原稿，说明阻碍转换的字段。

## 按任务选择资料

| 任务 | 读取 |
| --- | --- |
| 骨骼层级、IK、网格、蒙皮 | [01 建骨](references/01-rigging.md) · [08 命名与拼音词典](references/08-naming-glossary.md) |
| 呼吸、重心、节奏、循环、单次小动作 | [02 待机](references/02-idle.md) · [06 时间与节奏](references/06-timing-rhythm.md) |
| 头发、飘带、尾巴、布料、烟雾、水流 | [03 链式次级](references/03-chain-secondary.md) · [柔性运动与测量](references/flexible-motion.md) |
| 眼皮、瞳孔、眉毛、表情 | [04 眨眼与面部](references/04-blink-face.md) |
| 坐姿、钉脚、手持、漂浮物、场景 | [05 场景互动](references/05-scene-interaction.md) |
| 版本、时间轴和转换边界 | [07 JSON 格式](references/07-json-format.md) |
| 凝胶、水球或其他柔软部件的挤压与回弹 | [10 软体](references/10-soft-volume.md) |
| 头身转向、近远层视差或迁移已有伪 3D | [11 深度伪 3D](references/11-depth-pseudo3d.md) · [02 待机 §7](references/02-idle.md) |
| 骨骼分支、动画结构与交付检查 | [制作与交付](references/production.md) |
| 验收与故障排查 | [09 检查清单](references/09-checklist.md) · [对照练习与常见问题](examples/case-studies.md) |

## 交付

对最终文件再检查格式、引用和目标动作的关键姿势。循环动作还要检查接缝。按[验收清单](references/09-checklist.md)复查相关部位，确认原有动作与非目标通道得到保留。交付 JSON 及配套图片，使用图集时包含图集和全部贴图页。仅在实际生成后列出原生文件。

分别说明数据检查、本地软件预览、匹配版本的官方运行时采样和编辑器导入结果。遇到 `PREVIEW LIMIT` 或缺少工具、贴图时，列出具体未验证项。只凭 lint 分数无法确认画面、蒙皮与约束效果。
