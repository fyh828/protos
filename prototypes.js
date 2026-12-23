// Manifest of every prototype. The hub (index.html) renders this list.
// Keep entries sorted newest first. `path` is relative to the repo root and ends with `/`.
// Optional `versions` (newest first; the first is the latest and has the same path as the
// entry): each { name, date, path, notes: [short lines] }. The hub and shared/versions.js
// turn it into a version dropdown.
window.PROTOTYPES = [
  {
    title: "RelicLoom: Core Loop",
    path: "ideas/relicloom-core-loop/",
    pitch: "Repair small clockwork creatures by fitting gears, cranks and cams onto square shafts, test-running the machine until it moves the way it should, then waking it up. Slots never hint at what goes in them: you read the parts, run the machine and see what went wrong.",
    status: "prototype",
    created: "2026-12-19",
    group: "Ideas",
    tags: ["3d", "mechanical-puzzle", "three.js"],
    versions: [
      {
        name: "V2",
        date: "2026-12-23",
        path: "ideas/relicloom-core-loop/",
        notes: [
          "画面全部重做：手绘水粉质感的 3D，黄铜和蓝灰钢零件、铆钉钢框石板、木质工作台、浮空岛远景",
          "输出物件重新建模：折纸风车、箭头转盘、小锤和铃铛、小机器人、会开合的花、太阳和月亮",
          "唤醒第 6 关的花之前，世界像一张褪色的底稿；唤醒之后，颜色从花心涌向整个画面",
          "新光效：沿传动链流动的光珠、卡死时的撞击火花、唤醒光球和光环",
          "界面重做：铆钉面板和手写体，每关一张实时渲染的预览图，大小随窗口缩放",
          "规则、关卡和数值完全不变，通关记录两个版本通用"
        ]
      },
      {
        name: "V1",
        date: "2026-12-19",
        path: "ideas/relicloom-core-loop/v1/",
        notes: [
          "首个版本：8 关，11 种零件，完整的组装、试运转、拆解、唤醒循环",
          "简单几何体加纯色材质的占位画面"
        ]
      }
    ]
  },
  {
    title: "Unknown Protocol II",
    path: "ideas/unknown-protocol-ii/",
    pitch: "Build a conveyor-belt factory of color-blind robots from a shop, then watch it run for 22 seconds: robots grab cards in the colors their lenses let them see, fire matching sets for score, and the factory must hit a rising target each round. Lenses are scarce, and how you collect them decides the run's color build: mono, multi, composite or colorless.",
    status: "prototype",
    created: "2026-12-06",
    group: "Ideas",
    tags: ["factory", "auto-battler", "color-mixing"],
    versions: [
      {
        name: "V3",
        date: "2026-12-10",
        path: "ideas/unknown-protocol-ii/",
        notes: [
          "全新美术：参照概念图的深蓝图纸风格，细网格加十字准星，等宽字体配大写英文标签（游戏文字仍是中文）",
          "传送带改成圆角管道，卡牌过弯更顺；卡牌是纯色方块，用小圆点显示被中继增幅过几次",
          "机器人改成线稿图标加圆形外壳：圆环显示镜片，外圈细环显示装填、冷却和耐心（蓝→黄→红），弹仓小方块和状态标签一目了然",
          "覆盖范围改为半透明的扇形光锥",
          "顶栏重做：分段分数条带当前位置标记，1x/2x/3x 倍速直接点选，金币移到右侧",
          "运行时侧栏新增每秒得分和每秒产牌柱状图",
          "去掉所有 emoji；规则和数值完全不变"
        ]
      },
      {
        name: "V2",
        date: "2026-12-07",
        path: "ideas/unknown-protocol-ii/v2/",
        notes: [
          "3 条命：未达标扣一颗心，领一笔补助后重打本关，心碎完才算失败",
          "流程扩到 5 大关 × 3 小关，传送带每大关变形：第 4 关四层蛇形加第三个入口，第 5 关首尾相连成回环总线",
          "颜色流派：商店机器人不再自带镜片，镜片要从镜片货架和镜片库存一枚枚收集，决定走单色、异色、复合还是无色",
          "不戴镜片的射手和融合机进入常规模式：来牌就抓，碰巧同色照样爆发，凑不上打常规射击，不会哑火",
          "新协议单色专精、三色轮转，重做纯白协议；扩张三选一保底出当前流派的协议",
          "4 个开局蓝图，各对应一个流派",
          "防数值爆炸：融合出的牌不能再融合，中继增幅不会重复作用；分数目标按自动测试重新拟合"
        ]
      },
      {
        name: "V1",
        date: "2026-12-06",
        path: "ideas/unknown-protocol-ii/v1/",
        notes: [
          "首个版本：3 大关 × 3 小关，未达标即本局结束",
          "7 种机器人（合成升到 3 级）、10 个协议、3 个开局蓝图",
          "商店机器人随机自带镜片"
        ]
      }
    ]
  },
  {
    title: "Color Chorus 有声有色",
    path: "ideas/color-chorus/",
    pitch: "Lead a tiny choir of red, yellow and blue singers through a stage show: their songs dye line-art props, overlapping songs mix the colors, and a scene is won when every prop shows its true color at the same moment.",
    status: "prototype",
    created: "2026-10-28",
    group: "Ideas",
    tags: ["puzzle", "platformer", "color-mixing"]
  },
  {
    title: "Uncolored 未上色",
    path: "ideas/uncolored/",
    pitch: "Explore a blank pencil-sketch world, paint each doodle its true color so you can pick it up, then pack your finds into a picky creature's bag to earn keys that open more of the map.",
    status: "prototype",
    created: "2026-10-28",
    group: "Ideas",
    tags: ["painting", "exploration", "packing"]
  }
];
