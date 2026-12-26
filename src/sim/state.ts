import type { City, Vehicle } from '../game/rules'
import type { Vec } from '../world/layout'
import type { CaseId, Kind } from '../cases/unlocks'

export type Scene = 'station' | 'garage' | 'city'
export type Officer = 'alex' | 'kim' | 'sam' | 'noor' | 'love'
export interface Build {
  paint: number; style: 0|1|2; armor: 0|1|2; turbo: boolean; lightbar: 0|1|2; trim: 0|1|2; decal: 0|1|2; horn: 0|1|2|3
  lamps: boolean; flag: boolean; radar: boolean; duck: boolean; extraA: boolean; extraB: boolean
}
export const RIDES = ['car', 'van', 'mc', 'moped'] as const
export type Ride = (typeof RIDES)[number]
export interface Actor {
  id: string; kind: string; look: string; x: number; z: number; y: number; yaw: number
  mode: string; t: number; speed: number; path: Vec[]; owner: 'case'|'dispatch'|'help'|'sim'; data: number
  /** Getaway vehicle for actors of kind car. */
  ride?: Ride
  /** Sprayed or farted on: runs at half speed until this time. */
  slowUntil?: number
  /** A hard thief: bigger, faster, and wriggles free once when first caught. */
  elite?: boolean
  dodged?: boolean
}
export type PuzzleType = 'print'|'tread'|'fingerprint'|'match'|'count'|'sequence'|'circuit'|'code'
export interface Puzzle {
  type: PuzzleType; answer: number[]; options: number[]; input: number[]; fails: number; showing: boolean; solved: boolean
}
export interface CaseState {
  stage: number; done: boolean; scratch: number[]; items: string[]; time: number; assisted: boolean; fails: number
  clears: number; bestTime: number | null; bestScore: number
  /** Where the suspect and their car were when the last stage ended. */
  at: Vec | null; car: Vec | null
}
export interface Live {
  id: string; call: string; phase: 'offer'|'chase'; left: number; age: number; near: number; stopped: boolean
  /** 0-100: how close the siren has come to making a driver give up. */
  heat: number
  matAt: number
}
export interface State {
  v: 1; seed: number; time: number; scene: Scene; officer: Officer; uniform: 0|1|2; storeOpen: boolean
  vehicle: Vehicle; builds: Record<Vehicle, Build>; hp: Record<Vehicle, number>
  pos: Vec & { yaw: number }; room: Vec & { yaw: number }; seated: boolean; speed: number; alt: number; landing: boolean; landAt: Vec | null; vx: number; vz: number
  parked: Record<Vehicle, Vec & { yaw: number }>
  hearts: number; safeUntil: number; stinkMs: number; sprayAt: number; radioAt: number; prankAt: number; recover: number; siren: boolean
  city: City
  dispatch: { bag: string[]; lastSuspect: string; lastArea: string; next: number; seq: number; eliteIn: number; live: Live | null; settled: string[] }
  active: CaseId | null; cases: Partial<Record<CaseId, CaseState>>
  checkpoint: Vec & { seated: boolean; vehicle: Vehicle }
  actors: Actor[]; puzzle: Puzzle | null; stageKind: Kind | null
  collected: string[]; secrets: string[]; medals: string[]
  stats: { captures: number; careful: number; crashes: number; pets: number; helps: number; areas: string[] }
  help: { task: number; step: number; ready: number[] }
  broken: Record<string, number>
  settings: { music: number; effects: number; muted: boolean; reducedMotion: boolean; speech: boolean; tipsSeen: string[] }
}

const build = (paint: number): Build => ({ paint, style: 0, armor: 1, turbo: false, lightbar: 0, trim: 0, decal: 0, horn: 0, lamps: true, flag: false, radar: false, duck: true, extraA: false, extraB: false })

export function freshState(seed = 1234): State {
  return {
    v: 1, seed, time: 0, scene: 'station', officer: 'alex', uniform: 0, storeOpen: false, vehicle: 'car',
    builds: { car: build(0), bike: build(0), heli: build(0) }, hp: { car: 160, bike: 160, heli: 160 },
    pos: { x: -30, z: -12, yaw: 0 }, room: { x: -0.6, z: 2.6, yaw: 0 }, seated: false, speed: 0, alt: 0, landing: false, landAt: null, vx: 0, vz: 0,
    parked: { car: { x: -30, z: -3, yaw: Math.PI / 2 }, bike: { x: -18, z: -15, yaw: Math.PI / 2 }, heli: { x: -58, z: -20, yaw: 0 } },
    hearts: 3, safeUntil: 0, stinkMs: 0, sprayAt: 0, radioAt: 0, prankAt: 0, recover: 0, siren: false,
    city: { points: 120, resources: 90, safety: 95 },
    dispatch: { bag: [], lastSuspect: '', lastArea: '', next: 22, seq: 0, eliteIn: 12, live: null, settled: [] },
    active: null, cases: {}, checkpoint: { x: -30, z: -12, seated: false, vehicle: 'car' },
    actors: [], puzzle: null, stageKind: null, collected: [], secrets: [], medals: [],
    stats: { captures: 0, careful: 0, crashes: 0, pets: 0, helps: 0, areas: [] },
    help: { task: -1, step: 0, ready: [0, 0, 0] }, broken: {},
    settings: { music: 0.5, effects: 0.8, muted: false, reducedMotion: false, speech: false, tipsSeen: [] },
  }
}
