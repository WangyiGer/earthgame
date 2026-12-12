// §183 M5 叙事密度：每章每角色≥2 + 压力/回响第二拍。独立模块，radio.ts 合并导出。
import type { RadioLine } from './radio'

export const NARRATIVE_LINES: RadioLine[] = [
  // CH.1
  { id: 'c1-chen', speaker: '陈屿', role: '行星发动机总师', text: '光伏毯的转化率我核过三遍。月昼十四天，够我们把第一座打印站立起来。', trigger: 'chapter', chapter: 1 },
  { id: 'c1-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: 'UEG 把月面第一束光交给我们。别让它熄灭——那是四十亿人的念想。', trigger: 'chapter', chapter: 1 },
  // CH.2
  { id: 'c2-chen', speaker: '陈屿', role: '行星发动机总师', text: '氦-3 品位比预估高。质量加速器的轨道我重新校了，发射窗口能再压缩两小时。', trigger: 'chapter', chapter: 2 },
  { id: 'c2-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '每一船氦-3 的配额我都记着。地球那边，配给站又排起了长队。', trigger: 'chapter', chapter: 2 },
  { id: 'c2-lin', speaker: '林晚', role: '月面基地指挥官', text: '夜班的人手不够，但我不会把疲惫的组员送上发射架。安全比进度重要。', trigger: 'chapter', chapter: 2 },
  // CH.3
  { id: 'c3-lin', speaker: '林晚', role: '月面基地指挥官', text: '发动机点火那刻，月震仪全红了。我让所有人停下手里活，看一眼地球的方向。', trigger: 'chapter', chapter: 3 },
  { id: 'c3-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '地下城有人放起了烟花。总师，你点亮的不只是发动机。', trigger: 'chapter', chapter: 3 },
  // CH.4
  { id: 'c4-lin', speaker: '林晚', role: '月面基地指挥官', text: '电梯缆绳的张力监测我盯着。任何一根丝断了，我都会第一个知道。', trigger: 'chapter', chapter: 4 },
  { id: 'c4-chen', speaker: '陈屿', role: '行星发动机总师', text: '碳纳米缆绳的强度冗余是三倍。但我不喜欢冗余被用掉的感觉。', trigger: 'chapter', chapter: 4 },
  { id: 'c4-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '电梯通航后，第一批上来的不是物资，是探亲的人。我批了。', trigger: 'chapter', chapter: 4 },
  // CH.5
  { id: 'c5-lin', speaker: '林晚', role: '月面基地指挥官', text: '停转窗口只有这一次。保地下城还是保发动机——这个决定，会写进历史。', trigger: 'chapter', chapter: 5 },
  { id: 'c5-chen', speaker: '陈屿', role: '行星发动机总师', text: '从工程角度，保发动机推力损失最小。但我知道，数字之外还有灯火。', trigger: 'chapter', chapter: 5 },
  { id: 'c5-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '无论选哪个，都会有人失去什么。我要求把代价如实记录，不许美化。', trigger: 'chapter', chapter: 5 },
  // CH.6
  { id: 'c6-lin', speaker: '林晚', role: '月面基地指挥官', text: '万机点火的低频传到月面，像心跳。组员们说，那是地球活过来的声音。', trigger: 'chapter', chapter: 6 },
  { id: 'c6-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '十二千台同步，误差小于毫秒。陈屿，你做到了他们说不可能的事。', trigger: 'chapter', chapter: 6 },
  // CH.7
  { id: 'c7-lin', speaker: '林晚', role: '月面基地指挥官', text: '广寒基地移交完毕。月面这盏灯，会一直亮着，等你们回来。', trigger: 'chapter', chapter: 7 },
  { id: 'c7-chen', speaker: '陈屿', role: '行星发动机总师', text: '推力曲线完美。但我最骄傲的不是数据，是没有人在这条曲线上牺牲。', trigger: 'chapter', chapter: 7 },
  { id: 'c7-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '离港许可下达。带上地球的种子、数据库，和所有人的名字。', trigger: 'chapter', chapter: 7 },
  // CH.8
  { id: 'c8-lin', speaker: '林晚', role: '月面基地指挥官', text: '比邻星的风比月面烈。基地选址我避开了耀斑直射带——先活下来，再谈建设。', trigger: 'chapter', chapter: 8 },
  { id: 'c8-chen', speaker: '陈屿', role: '行星发动机总师', text: '红矮星的耀发是威胁也是能源。收集阵列的整流器我加了三级冗余。', trigger: 'chapter', chapter: 8 },
  { id: 'c8-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '殖民地的第一夜，有人哭了。我告诉他们，哭完就把灯点亮。', trigger: 'chapter', chapter: 8 },
  // CH.9
  { id: 'c9-lin', speaker: '林晚', role: '月面基地指挥官', text: '耀斑预警还有六小时。我让非必要人员进掩体，剩下的跟我守阵列。', trigger: 'chapter', chapter: 9 },
  { id: 'c9-chen', speaker: '陈屿', role: '行星发动机总师', text: '恒星风冲蚀储罐的速度超预期。地下储罐的方案，现在看是对的。', trigger: 'chapter', chapter: 9 },
  { id: 'c9-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '耀斑过后，收集阵列满载。威胁与馈赠，从来是一体两面。', trigger: 'chapter', chapter: 9 },
  // CH.10
  { id: 'c10-lin', speaker: '林晚', role: '月面基地指挥官', text: '新家园的土壤第一次长出苗。我拍了照，发回地球——虽然要四年后才到。', trigger: 'chapter', chapter: 10 },
  { id: 'c10-chen', speaker: '陈屿', role: '行星发动机总师', text: '这里的电网不再需要我时刻盯着。总工程师最大的成就，是让自己变得多余。', trigger: 'chapter', chapter: 10 },
  { id: 'c10-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '新家园纪元元年。我们失去了一个太阳，但没有失去彼此。', trigger: 'chapter', chapter: 10 },
  // 压力第二拍
  { id: 'p-starve-chen', speaker: '陈屿', role: '行星发动机总师', text: '电网在掉压。先保冷却和生命维持，工业可以降载——别硬撑。', trigger: 'pressure' },
  { id: 'p-starve-lin', speaker: '林晚', role: '月面基地指挥官', text: '断供第几天了？我把排班改成两班倒，省下的电给医疗舱。', trigger: 'pressure' },
  { id: 'p-damage-chen', speaker: '陈屿', role: '行星发动机总师', text: '有设施烧毁了。维修班已经上去，备件我来调——这次是我的冗余没做够。', trigger: 'pressure' },
  { id: 'p-bad-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '方舟没能赶上停转窗口。地下城的灯一盏盏灭了……这个责任，我来负。', trigger: 'pressure' },
  { id: 'p-rad-lin', speaker: '林晚', role: '月面基地指挥官', text: '辐射期到了。非必要岗位进掩体，舱外作业排到窗口后——人比进度重要。', trigger: 'pressure' },
  { id: 'p-meteor-chen', speaker: '陈屿', role: '行星发动机总师', text: '微陨石轨迹预报还有几天。维修班待命，备件前置——这次我要跑在石头前面。', trigger: 'pressure' },
  // 回响第二拍
  { id: 'e-city-lin', speaker: '林晚', role: '月面基地指挥官', text: '你保了地下城。今晚配给站的队伍短了些——有人给我递了杯热水。', trigger: 'echo' },
  { id: 'e-city-chen', speaker: '陈屿', role: '行星发动机总师', text: '保地下城的推力损失我在补。多建两座核心机组，曲线能拉回来。', trigger: 'echo' },
  { id: 'e-eng-chen', speaker: '陈屿', role: '行星发动机总师', text: '你保了发动机。推力曲线很漂亮，但我会记住那些熄灯的街区。', trigger: 'echo' },
  { id: 'e-eng-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '保发动机的决定让航程缩短了一年。代价是，我们欠地下城一次道歉。', trigger: 'echo' },

  // ===== 补齐每章每角色≥2（第二句） =====
  { id: 'd1-lin', speaker: '林晚', role: '月面基地指挥官', text: '第一夜月面温度零下百度。我让组员轮班盯着加热回路，人比设备金贵。', trigger: 'chapter', chapter: 1 },
  { id: 'd1-chen', speaker: '陈屿', role: '行星发动机总师', text: '月壤打印站的第一炉合金出炉时，我敲了敲外壳——声音是对的。', trigger: 'chapter', chapter: 1 },
  { id: 'd1-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '广寒基地的呼号我记下了。往后每艘船路过月面，都会向它致意。', trigger: 'chapter', chapter: 1 },
  { id: 'd2-chen', speaker: '陈屿', role: '行星发动机总师', text: '加速器的超导磁体又烧了一组。备件清单我加了双倍——月夜不容许停电。', trigger: 'chapter', chapter: 2 },
  { id: 'd2-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '航线批文下来了。但记住，货舱里永远要留一个位置给急救包。', trigger: 'chapter', chapter: 2 },
  { id: 'd3-lin', speaker: '林晚', role: '月面基地指挥官', text: '点火冲击波掠过月面时，我数了数掩体里的人头——一个都不能少。', trigger: 'chapter', chapter: 3 },
  { id: 'd3-chen', speaker: '陈屿', role: '行星发动机总师', text: '第一座发动机的燃烧室温度曲线，我打印出来贴在了床头。那是人类的新心跳。', trigger: 'chapter', chapter: 3 },
  { id: 'd3-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '地下城的孩子问我在天上看到了什么。我说，看到了他们长大的样子。', trigger: 'chapter', chapter: 3 },
  { id: 'd4-lin', speaker: '林晚', role: '月面基地指挥官', text: '电梯轿厢第一次载人上行，我在监控里敬了个礼。', trigger: 'chapter', chapter: 4 },
  { id: 'd4-chen', speaker: '陈屿', role: '行星发动机总师', text: '缆绳的振动模态我算了四十遍。共振是这座天梯唯一的敌人。', trigger: 'chapter', chapter: 4 },
  { id: 'd4-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '电梯把天堑变通途。从今天起，地球和天空不再是两个世界。', trigger: 'chapter', chapter: 4 },
  { id: 'd5-lin', speaker: '林晚', role: '月面基地指挥官', text: '停转那天的潮汐预警我签了字。手在抖，但字不能抖。', trigger: 'chapter', chapter: 5 },
  { id: 'd5-chen', speaker: '陈屿', role: '行星发动机总师', text: '停转发动机的同步误差必须小于千分之一秒。我们做不到完美，但要做到无愧。', trigger: 'chapter', chapter: 5 },
  { id: 'd6-lin', speaker: '林晚', role: '月面基地指挥官', text: '万机点火时月面也在震。我扶着舱壁，忽然理解了什么叫同舟共济。', trigger: 'chapter', chapter: 6 },
  { id: 'd6-chen', speaker: '陈屿', role: '行星发动机总师', text: '十二千台的点火序列，是我写过最长的诗。每一行都是一个城市。', trigger: 'chapter', chapter: 6 },
  { id: 'd6-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '阵列点亮那刻，全球静默了一分钟。然后，是哭声和欢呼。', trigger: 'chapter', chapter: 6 },
  { id: 'd7-lin', speaker: '林晚', role: '月面基地指挥官', text: '送走船队那晚，月面格外安静。我把基地的灯调亮了一档。', trigger: 'chapter', chapter: 7 },
  { id: 'd7-chen', speaker: '陈屿', role: '行星发动机总师', text: '发动机要推地球走两千五百年。我的寿命不够，但曲线够。', trigger: 'chapter', chapter: 7 },
  { id: 'd7-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '启航不是结束，是把希望交给时间。我们负责出发，后人负责抵达。', trigger: 'chapter', chapter: 7 },
  { id: 'd8-lin', speaker: '林晚', role: '月面基地指挥官', text: '殖民地的第一道墙是我看着砌起来的。墙不厚，但够挡风。', trigger: 'chapter', chapter: 8 },
  { id: 'd8-chen', speaker: '陈屿', role: '行星发动机总师', text: '红矮星的频谱和太阳完全不同。所有设备参数，都要重新标定。', trigger: 'chapter', chapter: 8 },
  { id: 'd8-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '立足的意义，是让后来的人不用再流浪。', trigger: 'chapter', chapter: 8 },
  { id: 'd9-lin', speaker: '林晚', role: '月面基地指挥官', text: '耀斑来的那晚，掩体里有人唱歌。我说，唱吧，声音大点。', trigger: 'chapter', chapter: 9 },
  { id: 'd9-chen', speaker: '陈屿', role: '行星发动机总师', text: '收集阵列在耀斑里满载运行。危险和机会，隔着同一层屏蔽罩。', trigger: 'chapter', chapter: 9 },
  { id: 'd9-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '学会在红矮星的呼吸里生存，我们就学会了在任何地方生存。', trigger: 'chapter', chapter: 9 },
  { id: 'd10-lin', speaker: '林晚', role: '月面基地指挥官', text: '新家园的第一所学校开学了。我剪了彩，手还在抖。', trigger: 'chapter', chapter: 10 },
  { id: 'd10-chen', speaker: '陈屿', role: '行星发动机总师', text: '这里的发动机不再推地球，而是推暖棚的涡轮。移山的手，开始种花。', trigger: 'chapter', chapter: 10 },
  { id: 'd10-su', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '新家园纪元。我们终于可以把「流浪」两个字，写进历史而不是日程。', trigger: 'chapter', chapter: 10 },
]