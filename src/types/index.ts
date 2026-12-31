export type TerminalId = 'T1' | 'T2';
export type AircraftCategory = 'C' | 'E';
export type FlightDirection = 'ARR' | 'DEP';
export type RunwayDirection = 'SOUTH' | 'NORTH';
export type WeatherMode = 'CAVOK' | 'RAIN' | 'LVP';
export type ThemeMode = 'dark' | 'light';
export type FlowLevel = 1 | 2 | 3;
export type TabName = 'strips' | 'control' | 'stands' | 'audit' | 'config' | 'logs';
export type StripFilter = 'ALL' | 'ARR' | 'DEP' | 'HOLD' | 'QUEUE';
export type StandFilter = 'ALL' | 'T2' | 'T1' | 'OCC';
export type LogLevel = 'info' | 'success' | 'warn' | 'error';
export type QueueType = 'ARR' | 'DEP' | 'CROSS' | null;

export type FlightPhase =
  | 'APPROACH'
  | 'REQ_LAND'
  | 'LANDING'
  | 'VACATING'
  | 'TAXI_IN'
  | 'HOLD_CROSS'
  | 'CROSSING'
  | 'TURNAROUND'
  | 'REQ_CLR'
  | 'REQ_PUSH'
  | 'PUSHBACK'
  | 'REQ_TAXI'
  | 'TAXI_OUT'
  | 'HOLD_SHORT'
  | 'LINE_UP'
  | 'TAKEOFF'
  | 'GO_AROUND';

export type HoldGate =
  'LAND_EAST' | 'CROSS_WEST' | 'CROSS_EAST' | 'TAXI_OUT_REQ' | 'TAKEOFF_WEST' | 'CLEAR_TAKEOFF';

export type AtcCommand =
  | 'ISSUE_CLR'
  | 'CLEAR_PUSH'
  | 'CLEAR_TAXI'
  | 'CLEAR_LAND'
  | 'CONTINUE_APP'
  | 'CLEAR_CROSS'
  | 'LINE_UP'
  | 'TAKEOFF'
  | 'TOGGLE_HOLD'
  | 'GO_AROUND';

export interface RunwayDef {
  x: number;
  y1: number;
  y2: number;
  w: number;
  dispTop?: number;
  dispBot?: number;
  nameS: string;
  nameN: string;
  len: string;
}

export interface HoldingPoint {
  id: string;
  x: number;
  y: number;
  desc: string;
}

export interface Stand {
  id: string;
  gate: string;
  terminal: TerminalId;
  zone: string;
  x: number;
  y: number;
  twyX: number;
  heading: number;
  maxCat: AircraftCategory;
  kind: '廊桥' | '远机位';
  occupiedBy: number | null;
  reservedBy: number | null;
  maintenance: boolean;
}

export interface Waypoint {
  x: number;
  y: number;
  phase: FlightPhase;
  spd: number;
  holdGate?: HoldGate;
  tag?: string;
}

export interface FlightTemplate {
  prefix: string;
  airline: string;
  term: TerminalId;
  routes: string[];
  types: Array<[string, AircraftCategory]>;
}

export interface Flight {
  id: number;
  callsign: string;
  airline: string;
  acType: string;
  cat: AircraftCategory;
  dir: FlightDirection;
  route: string;
  terminal: TerminalId;
  standId: string;
  gate: string;
  squawk: string;
  proc: string;
  phase: FlightPhase;
  x: number;
  y: number;
  heading: number;
  speedKt: number;
  waypoints: Waypoint[];
  wpIdx: number;
  manualLock: boolean;
  userHold: boolean;
  clearedLand: boolean;
  clearedClr: boolean;
  clearedPush: boolean;
  clearedTaxi: boolean;
  clearedCross: boolean;
  clearedLineUp: boolean;
  clearedTakeoff: boolean;
  continueApproach: boolean;
  priorityBoost: boolean;
  reqTimer: number;
  reqLogged: boolean;
  forceCross: boolean | null;
  usedEat: boolean;
  acdmPct: number;
  altFt: number;
  vsFpm: number;
  distNm: number;
  etaSec: number;
  sepAheadNm: number | null;
  wakeCat: string;
  activeFreq: string;
  queueType: QueueType;
  queuePos: number | null;
  emergency: boolean;
  yielding: boolean;
  ctotDelayMin: number;
  tobtSec: number;
  tsatSec: number;
  ctotSec: number;
  sibtSec: number;
}

export interface CreateFlightOptions {
  callsign: string;
  airline?: string;
  acType?: string;
  cat?: AircraftCategory;
  dir: FlightDirection;
  route?: string;
  terminal?: TerminalId;
  standId?: string;
  startPhase?: FlightPhase;
  startY?: number;
  acdmPct?: number;
}

export interface LogEntry {
  time: string;
  freq: string;
  callsign: string;
  msg: string;
  level: LogLevel;
}

export interface AuditCheck {
  id: string;
  title: string;
  ok: boolean;
  detail: string;
}

export interface QueuesSnapshot {
  arr: Flight[];
  dep: Flight[];
  cross: Flight[];
}

export interface MapLayers {
  taxiNames: boolean;
  eatHighlight: boolean;
  rwsl: boolean;
  labels: boolean;
  routes: boolean;
  stands: boolean;
}

export interface SimulationStats {
  completedMovements: number;
  eatUsedCount: number;
  crossUsedCount: number;
  spawnCooldown: number;
}

export interface RwslState {
  eastActive: boolean;
  westActive: boolean;
}

export interface FodPatrolState {
  active: boolean;
  y: number;
  timer: number;
}

export interface CameraState {
  x: number;
  y: number;
  scale: number;
  initialized: boolean;
}

export interface AppState {
  simTimeSec: number;
  speed: number;
  autoMode: boolean;
  runwayDir: RunwayDirection;
  eatEnabled: boolean;
  weather: WeatherMode;
  flowLevel: FlowLevel;
  theme: ThemeMode;
  layers: MapLayers;
  flights: Flight[];
  queues: QueuesSnapshot;
  nextFlightId: number;
  selectedFlightId: number | null;
  selectedStandId: string | null;
  followSelected: boolean;
  activeTab: TabName;
  stripFilter: StripFilter;
  standFilter: StandFilter;
  logs: LogEntry[];
  auditResults: AuditCheck[];
  stats: SimulationStats;
  rwsl: RwslState;
  fodPatrol: FodPatrolState;
  pekFlowControl: boolean;
  cam: CameraState;
}

export interface NextAction {
  cmd: AtcCommand;
  label: string;
  cls: string;
}

export interface CanvasPalette {
  bg: string;
  grid: string;
  apron: string;
  taxiway: string;
  taxiLine: string;
  eatStroke: string;
  rwyEast: string;
  rwyWest: string;
  rwyMark: string;
  terminal: string;
  terminalStroke: string;
  text: string;
  textMuted: string;
  labelBg: string;
  labelBorder: string;
}
