# 08 · 骨骼命名与部位词典

新建时用部位、左右和序号表达用途。接手已有动画时，先保留外部调用名、图层名和贴图路径。名称含义不明时，用 `node scripts/spine_inspect.js file.json --tree` 查看父子关系，再结合插槽和附件确认部位。

## 1. 命名格式

```text
<部位>[_<子部位>][_<侧别>][_<序号>]
```

- 左右按角色自身判断。人形模板使用 `_l`、`_r`，已有文件也可沿用 `_L`、`_R` 或 `zuo`、`you`。脚本中引用名称时大小写保持一致。
- 同一条链从根部向末梢递增，例如 `hair_side_l_01 → hair_side_l_02 → hair_side_l_03`。连续编号便于在 `extra` 中指定关节。
- 前缀用来区分作用。`ik_` 表示 IK 目标，`ctrl_` 表示控制骨，`turn_` 表示转向，`prop_` 表示道具，`fx_` 表示特效，`pet_` 或 `float_` 表示伴随物，`bg_` 表示背景。
- 骨骼、插槽和附件可以共享名称词干。例如 `eye_l` 插槽包含 `eye_l_open` 与 `eye_l_closed` 两个切换附件。需要加权或另挂控制骨时，在 `layers.json` 中显式指定 `bone`。
- 英文、拼音和缩写都可用于识别已有部件。自动绑定只匹配部分名称。生成后按[定位与绑定](01-rigging.md)检查每个图层实际跟随的骨骼。

## 2. 部位词典（英文与拼音）

### 躯干
| 部位 | 英文 | 拼音 |
| --- | --- | --- |
| 根 | root | gen |
| 总控 / 重心 | Main, master, hip, cog | zong, zhixin |
| 髋/胯 | hip, pelvis | kua |
| 臀 | butt | tun, pigu |
| 腰 | spine_01, waist | yao |
| 胸/躯干 | body, chest, spine_02, torso | xiong, shenti, qugan |
| 胸部（左右） | breast_L/R | zuoxiong / youxiong |
| 脖子 | neck | bozi |
| 头 | head | tou |
| 脸 | face | lian |

### 头部 / 面部
| 部位 | 英文 | 拼音 |
| --- | --- | --- |
| 前发/刘海 | hair_front, bangs | liuhai, qianfa |
| 侧发 | hair_side_L/R | cefa, binfa |
| 后发 | hair_back | houfa, toufahou |
| 头发（通用） | hair | toufa |
| 辫子/马尾 | braid, ponytail | bianzi, mawei |
| 呆毛 | ahoge | daimao |
| 眼睛 | eye_L/R | yanjing, zuoyan/youyan |
| 眼白 | eye_white, sclera | yanbai |
| 瞳孔/眼珠 | pupil, iris, eyeball | tongkong, yanzhu, yanqiu |
| 高光 | highlight | gaoguang |
| 上眼皮 | lid_upper | shangyanpi |
| 睫毛 | lash, eyelash | jiemao |
| 闭眼 | eye_closed, eye_close | biyan |
| 眉毛 | brow, eyebrow | meimao |
| 嘴 | mouth | zui, zuiba |
| 舌头 | tongue | shetou |
| 鼻子 | nose | bizi |
| 下巴 | jaw | xiaba |
| 耳朵 | ear | erduo, er, zuoer, youer |
| 头饰/帽子 | hat, accessory | maozi, toushi, fashi |
| 耳环 | earring | erhuan |

### 四肢
| 部位 | 英文 | 拼音 |
| --- | --- | --- |
| 肩 | shoulder | jian, jianbang |
| 上臂 | arm_l, arm_r, arm_upper | dabi |
| 前臂 | arm_lower, forearm | xiaobi |
| 手 | hand | shou, shouzhang |
| 手指 | finger_* | shouzhi, damuzhi, shizhi, zhongzhi, wumingzhi, xiaozhi |
| 大腿 | leg_upper, thigh | datui |
| 小腿 | calves_l, calves_r, leg_lower, shin | xiaotui |
| 脚 | foot | jiao |
| 膝甲/护具 | knee_pad | xijia, tuijia |

### 衣物 / 饰品
| 部位 | 英文 | 拼音 |
| --- | --- | --- |
| 披风 | cape | pifeng |
| 裙子/裙摆 | skirt | qunzi, qunbai |
| 袖子 | sleeve | xiuzi, xiukou |
| 外套 | coat | waitao |
| 衣领 | collar | lingzi |
| 飘带 | ribbon | piaodai |
| 腰带 | belt | yaodai |
| 斜挎带/肩带 | strap | xiedai |
| 绳子 | rope | shengzi |
| 项链/锁链 | necklace, chain | xianglian, suolian |
| 蝴蝶结 | bow | hudiejie |
| 围巾 | scarf | weijin |
| 铃铛 | bell | lingdang |

### 身体附属 / 道具 / 场景 / 特效
| 部位 | 英文 | 拼音 |
| --- | --- | --- |
| 尾巴 | tail | weiba |
| 翅膀 | wing | chibang |
| 触手 | tentacle | chushou |
| 手持道具 | prop, handheld | daoju, shouchi |
| 篮子 | basket | lanzi |
| 灯笼/灯 | lantern | denglong, deng |
| 背景 | background | beijing |
| 植物/草/树 | plant/grass/tree | zhiwu/cao/shu |
| 特效 | fx | texiao |
| 光效/散光 | glow, light | guangxiao, sanguang |
| 碎石 | debris | suishi |
| 烟/蒸汽 | smoke/steam | yan/zhengqi |
| 阴影 | shadow | yingzi, yinying |

## 3. 根据画面推断部位

1. 先检查插槽名、附件名和贴图。例如 `biyan` 可能代表闭眼附件，`toufa` 可能代表发片。
2. 检查父子关系和支点。头骨下沿发际线垂落的细链可能是头发，手腕附近的末端骨可能是道具挂点。坐姿、倒立或多角色画面尤其需要对照原画。
3. 对照运动规律。眼部多层同时短暂闭合可提示眨眼，匀速旋转的环形部件可能是光环。仅平移并带平移约束的点骨可进一步检查是否承担转向控制。
4. 用 `node scripts/spine_render.js file.json review --parts` 生成部件索引图。结合终端打印的编号、插槽与骨骼逐项核对。
5. 若需要重命名，先保存旧名到新名的映射。同步更新动画、约束、插槽、皮肤、附件引用和调用方，再比较改名前后的初始姿态与关键动作。
