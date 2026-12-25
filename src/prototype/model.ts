export const services = [
  {
    name: '普通挂号',
    group: '门诊',
    note: '一次普通门诊，不含专家、急诊及检查费',
    low: 30,
    high: 60,
  },
  {
    name: '夜间急诊',
    group: '门诊',
    note: '夜间接诊基础费，不含治疗及留观',
    low: 120,
    high: 220,
  },
  {
    name: '猫三联疫苗',
    group: '疫苗',
    note: '单针报价，不含抗体检测',
    low: 85,
    high: 130,
  },
  {
    name: '犬联疫苗',
    group: '疫苗',
    note: '单针报价，不含抗体检测',
    low: 90,
    high: 150,
  },
  {
    name: '血常规',
    group: '检查',
    note: '一次检测，采血和耗材可能另计',
    low: 70,
    high: 110,
  },
  {
    name: '腹部超声',
    group: '检查',
    note: '一次腹部超声，不含镇静费',
    low: 160,
    high: 280,
  },
  {
    name: '公猫绝育',
    group: '手术',
    note: '基础手术及麻醉，不含术前检查和术后用药',
    low: 380,
    high: 680,
  },
  {
    name: '母猫绝育',
    group: '手术',
    note: '基础手术及麻醉，不含术前检查和术后用药',
    low: 680,
    high: 1080,
  },
  {
    name: '宠物洗牙',
    group: '口腔',
    note: '基础洁牙，不含麻醉、检查及拔牙',
    low: 300,
    high: 550,
  },
  {
    name: 'X 光检查',
    group: '检查',
    note: '两张片，不含镇静费及额外体位',
    low: 180,
    high: 300,
  },
  {
    name: '犬绝育',
    group: '手术',
    note: '小型犬基础手术及麻醉，不含检查和用药',
    low: 680,
    high: 1300,
  },
  {
    name: '异宠门诊',
    group: '门诊',
    note: '一次基础问诊，需先确认可接诊物种',
    low: 100,
    high: 180,
  },
];
export const cities = ['上海', '北京', '广州', '深圳', '杭州', '成都'];
const areas = [
  ['徐汇区', '静安区', '浦东新区', '长宁区', '闵行区', '杨浦区'],
  ['朝阳区', '海淀区', '西城区', '东城区', '丰台区', '昌平区'],
  ['天河区', '越秀区', '海珠区', '荔湾区', '白云区', '番禺区'],
  ['南山区', '福田区', '宝安区', '龙岗区', '罗湖区', '龙华区'],
  ['西湖区', '拱墅区', '滨江区', '上城区', '余杭区', '萧山区'],
  ['武侯区', '锦江区', '青羊区', '成华区', '金牛区', '高新区'],
];
const names = [
  '爪印森林动物医院',
  '蓝屿宠物医疗中心',
  '橘子树猫专科医院',
  '小满动物医院',
  '青禾宠物诊所',
  '星野动物医院',
];
export const departments = [
  '猫科',
  '犬科',
  '异宠科',
  '骨科',
  '眼科',
  '口腔科',
  '皮肤科',
  '内科',
  '外科',
  '影像科',
];
const specs = [
  [0, 1, 3, 7, 9],
  [1, 0, 6, 5, 8],
  [0, 7, 4, 5],
  [2, 0, 1, 8],
  [0, 1, 6],
  [0, 1, 3, 4, 8, 9, 5],
];
const doctors = [
  '林知夏',
  '陆远川',
  '沈安禾',
  '许晨阳',
  '周以宁',
  '顾言秋',
  '乔南星',
  '江予安',
  '夏青',
  '方晓松',
  '齐云舟',
  '陈沐晴',
];
const surnames = [
  '林',
  '白',
  '苏',
  '叶',
  '季',
  '唐',
  '杨',
  '宋',
  '胡',
  '何',
  '罗',
  '王',
];
export const hospitals = cities.flatMap((city, i) =>
  names.map((name, j) => {
    const id = i * 6 + j,
      zone = areas[i][j],
      cats = specs[j].map((n) => departments[n]);
    const fees = services.map((s, k) => {
      if (
        (k === 1 && ![0, 3, 5].includes(j)) ||
        (k === 11 && j !== 3) ||
        ([3, 10].includes(k) && j === 2) ||
        (k === 8 && !cats.includes('口腔科')) ||
        ([6, 7, 9, 10].includes(k) && j === 4) ||
        (k === 5 && j === 4)
      )
        return null;
      const factor =
        [1, 0.86, 1.18, 0.96, 0.7, 1.26][j] +
        (i % 3) * 0.05 +
        ((k * j) % 4) * 0.04;
      return {
        low: Math.round((s.low * factor) / 5) * 5,
        high: Math.round((s.high * factor) / 5) * 5,
      };
    });
    return {
      id,
      city,
      zone,
      name: name + '（' + zone + '院）',
      brand: name,
      address:
        zone +
        ['云帆路', '星柚街', '晴屿路', '青栀街', '石榴路', '知春街'][j] +
        (68 + j * 12) +
        '号',
      distance: [1.2, 2.4, 3.1, 4.6, 5.2, 6.8][j],
      hours: [
        '24 小时',
        '09:00–21:00',
        '10:00–22:00',
        '24 小时',
        '09:00–19:00',
        '24 小时',
      ][j],
      night: !!fees[1],
      cats,
      fees,
      pets: j === 2 ? ['猫'] : j === 3 ? ['猫', '犬', '异宠'] : ['猫', '犬'],
      facilities: [
        ['独立猫诊室', 'CT', '住院部'],
        ['犬猫分区', '牙科工作站'],
        ['猫专属候诊室', '独立病房'],
        ['异宠保温箱', '独立病房'],
        ['独立诊室'],
        ['手术中心', 'CT', '监护室'],
      ][j],
      staff: [0, 1].map((n) => ({
        id: id * 2 + n,
        hospital: id,
        name: i
          ? surnames[(j * 2 + n + i) % 12] + doctors[j * 2 + n].slice(1)
          : doctors[j * 2 + n],
        years: [12, 8, 10, 6, 9, 15][j] - n,
        focus: cats.filter((_, k) => k % 2 === n || k === 0),
        days: [0, 2, 4].map((k) => (j + n + k) % 7),
        slot: n ? '14:00–18:00' : j === 2 ? '10:00–12:00' : '09:00–12:00',
      })),
    };
  }),
);
export type Hospital = (typeof hospitals)[number];
export const staff = hospitals.flatMap((h) => h.staff);
export const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export const money = (p: { low: number; high: number } | null) =>
  p ? '¥' + p.low + '–' + p.high : '暂无报价';
export function total(h: Pick<Hospital, 'fees'>, ids: number[]) {
  const values = ids.map((id) => h.fees[id]);
  return !ids.length || values.some((v) => !v)
    ? null
    : values.reduce<{ low: number; high: number }>(
        (a, v) => ({ low: a.low + v!.low, high: a.high + v!.high }),
        { low: 0, high: 0 },
      );
}
export const guides = [
  [
    '初次就诊',
    '第一次带宠物去医院',
    '确认接诊物种和预约要求',
    '整理既往病历、检查单和用药记录',
    '记录想咨询的问题，确认费用明细',
  ],
  [
    '夜间急诊',
    '如何确认夜间接诊',
    '确认今晚是否有对应科室医生值班',
    '核对夜间入口与接诊地点',
    '询问急诊费、留观费和支付方式',
  ],
  [
    '费用核对',
    '怎么看医院报价单',
    '核对项目名称、单位与数量',
    '确认麻醉、耗材和检查是否单列',
    '问清追加项目如何确认及结算',
  ],
  [
    '医生选择',
    '如何核对出诊信息',
    '确认医生所在分院和接诊物种',
    '核对排班日期与挂号方式',
    '确认复诊和报告解读安排',
  ],
];
