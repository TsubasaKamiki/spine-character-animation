# 安装并调用 Spine 角色动画技能

[下载技能 ZIP](https://github.com/TsubasaKamiki/spine-character-animation/releases/download/v1.0.1/spine-character-animation.zip) · [查看源代码](https://github.com/TsubasaKamiki/spine-character-animation)

打开一个可以下载、读写本地文件并运行命令的会话。选择下方对应助手的安装提示词，整段复制发送。两个助手使用同一台电脑、同一用户和默认技能目录时，只需安装一次。示例已用 Node.js 24 测试。

## 描述你想做的动作

安装后，在技能名后面写角色先做什么、接着怎么动、最后停在哪里。可以只做一次，也可以指定次数或循环。比如“抬手挥两下，点头，最后放下手”，还可以追加“第二次挥慢一点，其他动作保持不变”。下面两段调用示例可直接改成自己的动作。

## Codex

### 复制给 Codex 安装

```text
请帮我安装 Spine 角色动画技能 spine-character-animation v1.0.1。
从 https://github.com/TsubasaKamiki/spine-character-animation/releases/download/v1.0.1/spine-character-animation.zip 下载安装包。
核对 ZIP 的 SHA-256 是 1dd0734740595fe2797cc125c08fb289d49ff94e78f7b429cd88bacbcf0618df，不一致就停止。
将用户级技能目录设为 ~/.agents/skills/。如果已经存在 spine-character-animation 文件夹，保留原件，告诉我现有路径和版本差异，不要覆盖。
将 ZIP 中整个 spine-character-animation 文件夹解压到技能目录，保留原有结构。
确认入口为 <技能目录>/spine-character-animation/SKILL.md，避免重复嵌套。查看 node --version，进入 spine-character-animation 文件夹运行 node scripts/spine_compat_test.js，告诉我安装路径和测试结果。不要改我的项目文件。
```

### 用 `/` 选择技能

在 Codex CLI 或 IDE 扩展的新会话中，输入 `/skills`，选择 `spine-character-animation`，再输入动作要求。也可以输入 `$` 选择技能，或直接发送下方示例。桌面应用中可从技能列表查找，支持 `@` 选择技能的界面也可输入 `@spine` 搜索。

```text
$spine-character-animation 用已分层的 art.psd 做一段 3 秒的招手动画 wave。先抬起右手，轻快地挥两下，点一下头再放下手。双脚踩稳，袖口稍晚跟随。只播放一次。保留原 PSD，输出到新的 out/wave/ 目录并给我预览。
```

参见 [Codex 技能目录与调用方法](https://learn.chatgpt.com/docs/build-skills) 和 [Codex CLI 斜杠命令](https://developers.openai.com/codex/cli/slash-commands/)。

## DeepSeek Harness

### 复制给 DeepSeek Harness 安装

```text
请帮我安装 Spine 角色动画技能 spine-character-animation v1.0.1。
从 https://github.com/TsubasaKamiki/spine-character-animation/releases/download/v1.0.1/spine-character-animation.zip 下载安装包。
核对 ZIP 的 SHA-256 是 1dd0734740595fe2797cc125c08fb289d49ff94e78f7b429cd88bacbcf0618df，不一致就停止。
使用 DeepSeek Harness 的共享技能目录，默认是 ~/.agents/skills/。如果设置了 DSH_AGENTS_HOME，请使用该目录下的 skills/。
先检查是否已有同名技能。如果有，请保留原件，列出实际路径和版本差异，不要重复安装或覆盖。
将 ZIP 中整个 spine-character-animation 文件夹解压到技能目录，保留原有结构。
确认入口为 <技能目录>/spine-character-animation/SKILL.md，避免重复嵌套。查看 node --version，进入 spine-character-animation 文件夹运行 node scripts/spine_compat_test.js，告诉我安装路径和测试结果。不要改我的项目文件。
```

### 用 `/` 直接调用

打开素材所在的工作区，新建会话，在输入框输入 `/spine` 并选择 `spine-character-animation`。也可以直接发送整行，技能名和动作要求之间留一个空格。

```text
/spine-character-animation 用已分层的 art.psd 做一次鞠躬致意 bow。前半秒身体前倾，停半秒，再用 1 秒缓慢直起身，头发自然回落。最后保持站姿，不循环。保留原 PSD，输出到新的 out/bow/ 目录并给我预览。
```

参见 DeepSeek Harness 的[技能目录说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/skill/skill-filesystem/README.md)和[斜杠调用说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-skill/README.md)。

## 首次使用

- **换成你的素材。** 把 `art.psd` 换成自己的分层文件名，含空格的路径用双引号包住。按已有部件调整动作要求。用一个新的输出目录，避免覆盖旧动画。
- **检查安装。** 测试输出应包含 `PASS`。新会话里能选中技能，再试一次上方示例。生成后查看动画 JSON、贴图和 `review_sheet.png`。没有 PSD 时可先试 [README 中的点头示例](README.md#用示例骨架单独做一次点头)。
- **找不到技能。** 检查 `~/.agents/skills/spine-character-animation/SKILL.md`，其中 `~` 是运行助手的用户主目录。解压时避免多套一层仓库文件夹。检查项目里是否已有同名技能，再重新打开助手。
