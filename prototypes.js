// Manifest of every prototype. The hub (index.html) renders this list.
// Keep entries sorted newest first. `path` is relative to the repo root and ends with `/`.
// Optional `versions` (newest first; the first is the latest and has the same path as the
// entry): each { name, date, path, notes: [short lines] }. The hub and shared/versions.js
// turn it into a version dropdown.
window.PROTOTYPES = [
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
        name: "V2",
        date: "2026-12-07",
        path: "ideas/unknown-protocol-ii/",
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
