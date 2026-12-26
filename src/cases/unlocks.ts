import missions from '../content/missions.json' with { type: 'json' }
export type CaseId = 'M01'|'M02'|'M03'|'M04'|'M05'|'M06'|'M07'|'M08'|'M09'|'M10'|'M11'|'M12'|'M13'|'M14'|'M15'|'M16'|'M17'|'M18'|'M19'|'M20'
export interface Unlock { effect: string; where: string }
/** Every first-clear reward maps to a visible or audible effect. A missing case fails the type check. */
export const unlocks: Record<CaseId, Unlock> = {
  M01: { effect: 'starDecal', where: 'Gyllene stjärnor på bilens tak och dörrar' },
  M02: { effect: 'catEars', where: 'Kattöron på mössan och hjälmen' },
  M03: { effect: 'duckHorn', where: 'Välj tutan Anka i verkstaden' },
  M04: { effect: 'mailBag', where: 'Brevbärarväska på motorcykeln' },
  M05: { effect: 'starRims', where: 'Stjärnor på alla fälgar' },
  M06: { effect: 'limePaint', where: 'Lacken Lime i verkstaden' },
  M07: { effect: 'searchlight', where: 'Starkt sökarljus under helikoptern' },
  M08: { effect: 'bookUniform', where: 'Bokmönster på uniformen' },
  M09: { effect: 'cherry', where: 'Ett stort körsbär på biltaket' },
  M10: { effect: 'drumHorn', where: 'Välj tutan Trumma i verkstaden' },
  M11: { effect: 'rainbowFlag', where: 'Regnbågsvimpel när du väljer Flagga' },
  M12: { effect: 'bellHorn', where: 'Välj tutan Cykelklocka i verkstaden' },
  M13: { effect: 'silverHelmet', where: 'Silverhjälm på motorcykeln' },
  M14: { effect: 'starBar', where: 'Välj ljusrampen Stjärnor i verkstaden' },
  M15: { effect: 'antenna', where: 'Teleskopantenn på alla fordon' },
  M16: { effect: 'picnic', where: 'Picknickkorg på motorcykeln' },
  M17: { effect: 'fruitRadar', where: 'Kartan visar gömda märken i närheten' },
  M18: { effect: 'windStripes', where: 'Lila vindstrimmor efter fordonen' },
  M19: { effect: 'factoryKey', where: 'Öppnar fabrikens fruktlager' },
  M20: { effect: 'goldBadge', where: 'Gyllene polismärke på uniformen' },
}
export const missionList = missions as Mission[]
export interface Objective { kind: Kind; place: import('../world/layout').PlaceId; instruction: string }
export interface Mission { id: CaseId; title: string; brief: string; suspect: string | null; objectives: Objective[]; unlock: string; closingLine: string; points: number; boss?: boolean }
export type Kind = 'inspect'|'talk'|'collect'|'return'|'rescue'|'print'|'tread'|'fingerprint'|'trail'|'listen'|'match'|'count'|'sequence'|'circuit'|'code'|'heliScan'|'land'|'airCollect'|'bikeTrail'|'chaseFoot'|'chaseCar'|'cuff'|'dodge'|'mat'|'radio'
export const caseById = (id: string) => missionList.find(m => m.id === id)!
export function isOpen(id: CaseId, done: (id: CaseId) => boolean): boolean {
  const n = Number(id.slice(1))
  const three = (from: number) => [0, 1, 2, 3, 4].filter(i => done(missionList[from + i].id)).length >= 3
  if (n <= 5) return true
  if (n <= 10) return three(0)
  if (n <= 15) return three(5)
  if (n <= 17) return three(10)
  return done(missionList[n - 2].id)
}
export function lockReason(id: CaseId): string {
  const n = Number(id.slice(1))
  if (n <= 10) return 'Lös tre av uppdragen 1–5 först.'
  if (n <= 15) return 'Lös tre av uppdragen 6–10 först.'
  if (n <= 17) return 'Lös tre av uppdragen 11–15 först.'
  return `Lös uppdraget ”${missionList[n - 2].title}” först.`
}
