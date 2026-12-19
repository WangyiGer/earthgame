import { GALLERY_ASSETS } from '../three/gallery-assets'

/**
 * 建模展示馆 · 场景短片放映厅片目（阶段 AA）
 * ==================================================================
 * 片源为 `public/showcase/motion/*.mp4`（与 `docs/showcase/motion/*.mp4` 同源镜像，
 * 由 scripts/blender/render_gallery_scenes.py + compose_showreel_audio.py /
 * compose_motion_audio.py / compose_showreel.py 管线产出），
 * 海报为 `public/showcase/posters/*.jpg`（各片 t≈1.5–2.0 s 抽帧 1280×720）。
 *
 * 6 部片目：合辑 showreel（23 s，片头 / 片尾卡 + 章节字幕 + 6 处 0.5 s 交叉转场）
 * + 5 个场景各 4 s 单镜头（地球自转 / 云层漂移 / 景深跟焦 + 专属音轨）。
 */

export const GALLERY_SHOWREEL_ID = 'showreel'

export interface GalleryFilm {
  /** 片目 id：'showreel' 或展品 id */
  id: string
  /** 关联展品 id（合辑为 null） */
  assetId: string | null
  /** 片目编号（'00' 合辑 / '01'–'05' 场景） */
  no: string
  /** 中文片名 */
  title: string
  /** 英文代号 */
  enTitle: string
  /** 一句话看点 */
  desc: string
  /** 片源（public 下绝对路径） */
  src: string
  /** 海报（public 下绝对路径） */
  poster: string
  /** 时长短标签（'23.0 s' / '4.0 s'） */
  duration: string
  /** 时长（秒） */
  durationSec: number
  /** 片目主色（与展品主色 / 金色一致） */
  accent: string
  /** 规格徽标（逐条展示） */
  meta: string[]
}

interface SceneFilmSeed {
  /** 展品 id（= 片目 id = 文件名） */
  id: string
  /** 场景编号（与场景展示卡 SCENE 0N 一致） */
  no: string
  /** 中文场景名 */
  title: string
  /** 英文场景代号 */
  enTitle: string
  /** 镜头与声音看点 */
  desc: string
}

const SCENE_FILM_SEEDS: SceneFilmSeed[] = [
  {
    id: 'docking-collar',
    no: '01',
    title: '轨道港对接',
    enTitle: 'ORBITAL DOCKING PORT',
    desc: '三机位硬切：远景建立 → 中景主体 → 特写对接环；EVA 宇航员零重力漂浮作业 + 安全系绳；对接端口青灯呼吸、航标灯快闪；地球自转 + 云层漂移；遥测提示音与对接气动。',
  },
  {
    id: 'engine-nozzle',
    no: '02',
    title: '月面试车台点火',
    enTitle: 'LUNAR TEST STAND IGNITION',
    desc: '三机位硬切：远景建立 → 中景主体 → 特写喷口；试车观测组 3 名宇航员（指挥前指 + 记录待机）；真体积湍流尾焰外焰 3 次脉动；点火轰鸣（92→30 Hz 下扫）与持续低频咆哮。',
  },
  {
    id: 'he3-cryo-tank',
    no: '03',
    title: '月面采掘基地',
    enTitle: 'LUNAR MINING OUTPOST',
    desc: '三机位硬切：远景建立 → 中景主体 → 特写罐顶阀门；巡检员罐旁作业 + 搬运员前景行走；基座青环呼吸、泛光灯微闪；58 / 52 Hz 交替的工业低频律动与低温排放嘶声。',
  },
  {
    id: 'habitat-module',
    no: '04',
    title: '月面常驻基地',
    enTitle: 'LUNAR OUTPOST · HABITAT & DOME',
    desc: '三机位硬切：远景建立 → 中景主体 → 特写舷窗铜环；搬运员行走 + 货区作业员；舷窗暖光微呼吸、天线红灯快闪；地球自转 + 景深跟焦；温暖钟琴旋律。',
  },
  {
    id: 'nav-beacon',
    no: '05',
    title: '起降场夜航引导',
    enTitle: 'LANDING FIELD NIGHT GUIDE',
    desc: '三机位硬切：远景建立 → 中景主体 → 特写灯头光柱；引导员双发光指挥棒挥动 + 坪缘观察员；湍流光柱 1.75 次呼吸脉动；声呐信标 ping × 3（带双回波）+ 张力 riser 上扫。',
  },
]

const SHOWREEL_FILM: GalleryFilm = {
  id: GALLERY_SHOWREEL_ID,
  assetId: null,
  no: '00',
  title: '场景合辑 · SHOWREEL',
  enTitle: 'SCENE SHOWREEL · 23.00 s',
  desc: '片头卡 + 5 个场景 + 片尾卡，6 处 0.5 s 交叉转场；每场景叠加章节字幕层，场景内 3 机位硬切（1.5 s / 3.0 s），含 EVA 宇航员角色动画，原创程序化配乐与场景同步音效。',
  src: '/showcase/motion/showreel.mp4',
  poster: '/showcase/posters/showreel.jpg',
  duration: '23.0 s',
  durationSec: 23,
  accent: '#ffd9a0',
  meta: [
    '1600×900 · 24 fps · 23.00 s · H.264 + AAC 192k 立体声',
    '片头卡 + 5 场景章节字幕 + 片尾卡 · 6 处 0.5 s 交叉转场',
    'D 小调太空和声（Dm→B♭maj7→F→C→Dm→Dsus2）· 点火轰鸣 / 声呐信标 / 转场 whoosh',
  ],
}

const SCENE_FILMS: GalleryFilm[] = SCENE_FILM_SEEDS.map((seed) => {
  const asset = GALLERY_ASSETS.find((a) => a.id === seed.id)
  const accent = asset?.color ?? '#7fe9ff'
  return {
    id: seed.id,
    assetId: seed.id,
    no: seed.no,
    title: seed.title,
    enTitle: `${seed.enTitle} · ${seed.no} / 05`,
    desc: seed.desc,
    src: `/showcase/motion/${seed.id}.mp4`,
    poster: `/showcase/posters/${seed.id}.jpg`,
    duration: '4.0 s',
    durationSec: 4,
    accent,
    meta: [
      '1600×900 · 24 fps · 4.00 s · H.264 + AAC 192k 立体声',
      `场景展示 SCENE ${seed.no} / 05 · 地球自转 + 云层漂移 + 景深跟焦`,
    ],
  }
})

export const GALLERY_FILMS: GalleryFilm[] = [SHOWREEL_FILM, ...SCENE_FILMS]

export function isGalleryFilmId(id: string | null | undefined): id is string {
  return !!id && GALLERY_FILMS.some((f) => f.id === id)
}

export function findGalleryFilm(id: string | null | undefined): GalleryFilm {
  return GALLERY_FILMS.find((f) => f.id === id) ?? GALLERY_FILMS[0]
}

/**
 * 合辑短片 showreel.mp4 章节时间点（与 compose_showreel.py 的 xfade 剪辑严格对齐）：
 * 片头 0–3.0 s → 场景 01–05 各自完整显示起点 3.0 / 6.5 / 10.0 / 13.5 / 17.0 s → 片尾 20.5–23.0 s。
 * （xfade offset 2.5 / 6.0 / 9.5 / 13.0 / 16.5 / 20.0，duration 0.5 s，故每个场景在 offset+0.5 s 完全到位）
 */
export interface ShowreelChapter {
  /** 章节 id：'title' / 场景片目 id / 'outro' */
  id: string
  /** 起始时间（秒） */
  t: number
  /** 章节按钮短标签 */
  label: string
  /** 悬停提示 */
  hint: string
}

export const GALLERY_SHOWREEL_CHAPTERS: ShowreelChapter[] = [
  { id: 'title', t: 0, label: '片头', hint: '片头卡 · 0:00' },
  { id: 'docking-collar', t: 3, label: '01 轨道港对接', hint: 'SCENE 01 · 0:03' },
  { id: 'engine-nozzle', t: 6.5, label: '02 试车台点火', hint: 'SCENE 02 · 0:06.5' },
  { id: 'he3-cryo-tank', t: 10, label: '03 采掘基地', hint: 'SCENE 03 · 0:10' },
  { id: 'habitat-module', t: 13.5, label: '04 常驻基地', hint: 'SCENE 04 · 0:13.5' },
  { id: 'nav-beacon', t: 17, label: '05 夜航引导', hint: 'SCENE 05 · 0:17' },
  { id: 'outro', t: 20.5, label: '片尾', hint: '片尾卡 · 0:20.5' },
]

/** 当前播放时间落在哪个章节（返回章节下标；早于首章返回 0，超出末章返回末章） */
export function showreelChapterAt(timeSec: number): number {
  let hit = 0
  for (let i = 0; i < GALLERY_SHOWREEL_CHAPTERS.length; i++) {
    if (timeSec + 0.05 >= GALLERY_SHOWREEL_CHAPTERS[i].t) hit = i
  }
  return hit
}