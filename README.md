# Spine Character Animation

作者：miko.wu

把**已分层的 PSD** 或已有的 **Spine JSON** 交给助手，用自己的话描述角色怎么动。除了循环待机，也可以做一次挥手、连续点头、鞠躬致意，或让角色举起手中的道具。

> 用 art.psd 做一段 3 秒的招手动画。角色先抬起右手，轻快地挥两下，再点一下头，慢慢放下手。双脚始终踩稳，只播放一次。

- **建骨与绑定**　从 PSD / PSB 导出可见图层及坐标，建立骨骼、网格和权重。
- **制作动画**　按动作顺序安排骨骼关键帧，配合眨眼、头发和衣摆跟随。可按需加入转面视差和软体回弹。
- **检查结果**　查看骨骼树，复核平移首尾键、飘带错帧、脚底滑动和网格覆盖。也可以直接检查或修改已有 Spine JSON。

[下载技能 ZIP](https://github.com/TsubasaKamiki/spine-character-animation/releases/download/v1.0.1/spine-character-animation.zip)　·　[复制给 Codex 安装](INSTALL.md#codex)　·　[复制给 DeepSeek Harness 安装](INSTALL.md#deepseek-harness)

## 用一句话描述动作

可以先说动作，再补充**速度、次数和最后停在哪个姿势**。不用知道骨骼名称，也不用逐帧指定时间。

| 想要的效果 | 可以直接这样说 |
| --- | --- |
| 单次表演 | 让角色轻轻鞠躬，低头停半秒，再慢慢直起身。头发晚一点回落，动作结束后保持站姿。 |
| 道具互动 | 角色把手里的杯子举到嘴边，停一下，放回胸前。手指握住杯柄，杯子跟着手走。 |
| 循环动作 | 让角色每 4 秒挥一次手，手放下后停一拍。袖口稍晚跟上，循环衔接要自然。 |

还能接着修改上一版，例如“保留挥手的节奏，只把点头幅度减半”。可做的幅度取决于现有图层、关节和遮挡范围。

## 在 Spine 里看动画

[![圣诞角色的围巾骨骼、蒙皮权重与时间线](media/winter.jpg)](https://raw.githubusercontent.com/TsubasaKamiki/spine-character-animation/main/media/winter.mp4)

[下载圣诞角色实录 · MP4 · 4.64 MB](https://raw.githubusercontent.com/TsubasaKamiki/spine-character-animation/main/media/winter.mp4)　1920 × 1080，30 fps，19.6 秒。

这段 Spine 4.2.43 录屏演示循环待机。**00:03** 看围巾骨骼，**00:06.8** 看长发蒙皮，**00:10.6** 对照眼睛开合与时间线关键帧。彩色饼图显示各根骨骼对顶点的影响比例。第二次眨眼放慢至四分之一速度。

录屏展示已有工程，安装包不含角色原画和工程文件。

## 安装

先按[安装与调用教程](INSTALL.md)安装。Codex CLI 和 IDE 扩展输入 `/skills` 选择 `spine-character-animation`，也可以用 `$spine-character-animation`。DeepSeek Harness 输入 `/spine-character-animation`，空格后写动作要求。

### 手动安装

解压后将整个 `spine-character-animation` 文件夹放进助手的技能目录。保留 `SKILL.md`、`LICENSE`、`THIRD_PARTY_NOTICES.md`、`package.json` 和全部子目录。若已有同名技能，先保留旧版副本。支持 `.agents/skills` 的助手可使用下列路径。

| 范围 | 技能入口 |
| --- | --- |
| 当前用户（百分号变量） | `%USERPROFILE%\.agents\skills\spine-character-animation\SKILL.md` |
| 当前用户（主目录简写） | `~/.agents/skills/spine-character-animation/SKILL.md` |
| 仅当前项目 | `.agents/skills/spine-character-animation/SKILL.md` |

## 从已分层的 PSD 开始

在项目里打开新会话，附上分层 PSD，告诉助手你想要的动作。

> 用 $spine-character-animation 读取 art.psd 现有图层，做一段 2 秒的点头动作，命名为 nod。先轻轻抬头，再快速点一下头，最后缓慢回正。只做一次。用 Spine 4.2.43、30 fps，保留源文件，把动画和预览输出到新目录 out。

助手会从现有图层建骨和蒙皮，再生成动画与预览。查看 `out/nod.json`、配套贴图和 `out/review_sheet.png`。在播放器中关闭循环即可只播放一次。

直接使用命令行时，在技能目录运行下面的命令，将 `art.psd` 换成实际文件路径。

```sh
node scripts/psd_layers.js art.psd --rig-input out --sheet out/parts
```

这一步会写出 `out/layers.json`、`out/images/` 和图层总览。接着按[技能入口](SKILL.md)校准定位点、绑定并生成动画。重新导出时请选择新的目录，避免覆盖已校准的清单。

支持 8 位 RGB 和灰度 PSD / PSB 的未压缩或 RLE 像素层。半透明组内的部件重叠、复杂蒙版、剪贴和混合效果需对照原画复核。普通制作流程只需要分层 PSD 和 Node.js。

## 用示例骨架单独做一次点头

没有 PSD 时，可以在技能目录用 Node.js 运行下面两条命令。它们会生成一个名为 `nod` 的独立动作，并输出骨骼运动数据。

```sh
node scripts/spine_gen_secondary.js examples/rig.json out/demo/nod.json --anim nod --frames 60 --fps 30 --beat head at=5 len=45 rot=-10
node scripts/spine_render.js out/demo/nod.json x --motion --anim nod
```

这段 2 秒的头骨旋转只点一次，先反向预备，再低头、回正。示例骨架没有贴图。换成自己的角色时，先按角色朝向校准旋转方向，正脸点头还可配合面部控制骨。

## 用示例骨架制作待机

本例使用 Node.js 24 测试。以下命令只依赖 Node.js 内置模块，无需安装 npm 包。打开含有本文件的目录，在终端依次执行以下命令。

```sh
node scripts/spine_compat_test.js
node scripts/spine_gen_secondary.js examples/rig.json out/demo/idle.json --anim idle --frames 160 --fps 30 --breath hip ty=-4 --sway chest rot=2 phase=10 --sway head rot=4 phase=15 --chain ribbon_01,ribbon_02,ribbon_03 kind=ribbon phase=20
node scripts/spine_convert.js out/demo/idle.json --check
node scripts/spine_lint.js out/demo/idle.json
node scripts/spine_production_review.js out/demo/idle.json idle 160 30
node scripts/spine_render.js out/demo/idle.json x --motion
```

[示例骨架](examples/rig.json) 有 12 根骨骼，使用 Spine 4.2.43。`root` 与 `Main` 保持静止，地面和角色各有独立分支。运行后，`out/demo/idle.json` 中会生成 160 帧、30 fps 的 `idle` 动画。髋部每 80 帧呼吸一次，胸、头和三节飘带依次跟随。检查结果应有 `seamless loop (160f)`，制作检查的 `findingCount` 应为 0。运动报告会列出 `ribbon_03` 的行程。还可用[对照练习](examples/case-studies.md)改变节间延迟并叠加点头动作。

示例没有贴图，`--motion` 输出数值。若要看图，用自己的 JSON、配套图集和 PNG 贴图页运行以下命令。把 `character.json` 换成实际路径。预览命令需要已存在的输出目录，下面直接在当前目录生成 `review_sheet.png`。

```sh
node scripts/spine_inspect.js character.json --tree
node scripts/spine_render.js character.json review --sheet
```

## 接入自己的工程

先看[技能入口](SKILL.md)选择工作流。生成器会替换同一动画中对应骨骼的同类时间轴，请使用新的输出文件名。贴图需单独保留，移动 JSON 时检查相对路径。

| 任务 | 参考 |
| --- | --- |
| 从分层文件开始 | [定位点、图层清单与建骨](references/01-rigging.md) |
| 调整动作 | [待机](references/02-idle.md) · [链式运动](references/03-chain-secondary.md) · [眨眼](references/04-blink-face.md) |
| 检查骨骼和运动 | [层级与交付检查](references/production.md) · [可见摆幅测量](references/flexible-motion.md) |
| 排查问题 | [交付清单](references/09-checklist.md) · [对照练习与常见问题](examples/case-studies.md) |

## 动画检查工具

结构检查可以单独读取骨架 JSON。测量可见像素的运动时，还要准备贴图、图层坐标和测点。

| 脚本 | 输入与输出 |
| --- | --- |
| [spine_production_review.js](scripts/spine_production_review.js) | 读取 Spine 4.2 JSON，输出结构与时间轴提醒。可省略计划帧数和帧率，工具按最后一个键及文件帧率推算。若要判断是否缺少最后一帧，请传入计划值。 |
| [measure-flex.mjs](scripts/measure-flex.mjs) | 读取 Spine 4.2 JSON、原始图层偏移、贴图和测点，逐帧统计世界位移、扣除父骨后的位移与可见行程。 |

### 柔性摆幅测量（可选）

仅 `measure-flex.mjs` 需要额外安装 `@esotericsoftware/spine-core`。请先阅读[运行库许可](THIRD_PARTY_NOTICES.md)，再在本目录安装与示例匹配的 4.2 运行库。

```sh
npm install --no-save --no-package-lock --ignore-scripts @esotericsoftware/spine-core@4.2.120
node scripts/measure-flex.mjs --help
```

按[测点说明](references/flexible-motion.md)准备带贴图的工程。测量按 30 fps 采样，报告需使用新文件名。本包的纯骨架演示不含贴图，适合用 `--motion` 查看运动。

## 兼容范围

- 支持 Spine 3.7、3.8、4.0、4.1、4.2、4.3 的常用 JSON 结构。`latest` 在工具中固定为 `4.3.26`。转换前请查阅[格式与转换限制](references/07-json-format.md)。
- 若要与示例保持一致，建骨时传入 `--spine-version 4.2.43`。通用建骨脚本默认输出 3.8.99。脚本生成 JSON，无法直接编辑 `.spine` 或 `.skel`。本地预览对部分约束与附件有局限，遇到 `PREVIEW LIMIT` 时请用匹配版本的编辑器或运行时复核。
- 安装包不含编辑器、运行库或角色美术。建骨与蒙皮方法见[定位与绑定](references/01-rigging.md)。

## 许可

本项目的原创代码和文档采用 [MIT 许可证](LICENSE)。Copyright (c) 2026 miko.wu。分发副本或实质性部分时，请保留版权和许可声明。

可选的 Spine 运行库适用[独立许可](THIRD_PARTY_NOTICES.md)。演示视频和封面仅供观看。MIT 许可范围不含演示素材、角色美术、PSD 或第三方运行库。
