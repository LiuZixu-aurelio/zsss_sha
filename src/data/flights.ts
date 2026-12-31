import type { FlightPhase, FlightTemplate } from '@/types';

export const FLIGHT_TEMPLATES: FlightTemplate[] = [
  {
    prefix: 'MU',
    airline: '中国东方航空',
    term: 'T2',
    routes: [
      'PEK 北京首都',
      'CAN 广州白云',
      'SZX 深圳宝安',
      'CTU 成都双流',
      'XIY 西安咸阳',
      'CKG 重庆江北',
    ],
    types: [
      ['C919', 'C'],
      ['A320', 'C'],
      ['B77W', 'E'],
      ['A333', 'E'],
    ],
  },
  {
    prefix: 'FM',
    airline: '上海航空',
    term: 'T2',
    routes: ['PEK 北京首都', 'XMN 厦门高崎', 'KMG 昆明长水', 'CSX 长沙黄花'],
    types: [
      ['B738', 'C'],
      ['B789', 'E'],
    ],
  },
  {
    prefix: 'CA',
    airline: '中国国际航空',
    term: 'T2',
    routes: ['PEK 北京首都', 'CTU 成都双流', 'CKG 重庆江北', 'TSN 天津滨海'],
    types: [
      ['B789', 'E'],
      ['A359', 'E'],
      ['A321', 'C'],
    ],
  },
  {
    prefix: 'CZ',
    airline: '中国南方航空',
    term: 'T2',
    routes: ['CAN 广州白云', 'SZX 深圳宝安', 'WUH 武汉天河', 'URC 乌鲁木齐'],
    types: [
      ['A321', 'C'],
      ['B789', 'E'],
      ['A359', 'E'],
    ],
  },
  {
    prefix: 'HO',
    airline: '吉祥航空',
    term: 'T2',
    routes: ['SZX 深圳宝安', 'CAN 广州白云', 'SYX 三亚凤凰', 'XIY 西安咸阳'],
    types: [
      ['A320', 'C'],
      ['B789', 'E'],
    ],
  },
  {
    prefix: '9C',
    airline: '春秋航空',
    term: 'T1',
    routes: ['SZX 深圳宝安', 'KMG 昆明长水', 'SHE 沈阳桃仙', 'XMN 厦门高崎'],
    types: [['A320', 'C']],
  },
  {
    prefix: 'JL',
    airline: '日本航空',
    term: 'T1',
    routes: ['HND 东京羽田'],
    types: [['B788', 'E']],
  },
  {
    prefix: 'NH',
    airline: '全日空',
    term: 'T1',
    routes: ['HND 东京羽田'],
    types: [['B789', 'E']],
  },
  {
    prefix: 'CX',
    airline: '国泰航空',
    term: 'T1',
    routes: ['HKG 香港国际'],
    types: [
      ['A333', 'E'],
      ['A321', 'C'],
    ],
  },
  {
    prefix: 'BR',
    airline: '长荣航空',
    term: 'T1',
    routes: ['TSA 台北松山'],
    types: [['A333', 'E']],
  },
  {
    prefix: 'OZ',
    airline: '韩亚航空',
    term: 'T1',
    routes: ['GMP 首尔金浦'],
    types: [['A321', 'C']],
  },
];

export const SIDS = ['LAMEN 8', 'PIKAS 8', 'ADBAS 8', 'IBEGI 8', 'MIGOL 8'];
export const STARS = ['PUD 8', 'SUPAR 8', 'SASAN 8', 'AND 8'];

export const PHASE_LABELS: Record<FlightPhase, string> = {
  APPROACH: '五边进近',
  REQ_LAND: '请求着陆许可',
  LANDING: '着陆滑跑',
  VACATING: '快滑脱离跑道',
  TAXI_IN: '进港滑行',
  HOLD_CROSS: '请求穿越跑道',
  CROSSING: '穿越西跑道',
  TURNAROUND: '过站保障中',
  REQ_CLR: '请求航路放行',
  REQ_PUSH: '请求推出开车',
  PUSHBACK: '推出开车',
  REQ_TAXI: '请求滑出',
  TAXI_OUT: '滑出滑行',
  HOLD_SHORT: '请求进跑道',
  LINE_UP: '对正待起飞',
  TAKEOFF: '起飞离场',
  GO_AROUND: '复飞爬升',
};

export const REQUEST_PHASES: FlightPhase[] = [
  'REQ_LAND',
  'HOLD_CROSS',
  'REQ_CLR',
  'REQ_PUSH',
  'REQ_TAXI',
  'HOLD_SHORT',
  'LINE_UP',
];
