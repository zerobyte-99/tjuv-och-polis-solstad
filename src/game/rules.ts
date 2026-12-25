import tuning from '../content/balance.json' with { type: 'json' }
export type Vehicle = keyof typeof tuning.vehicles
export type City = typeof tuning.initial
export type Outcome = 'caught' | 'escaped'
const bounded = (x:number) => Math.min(100, Math.max(0,x))

/** Apply only on the first transition to a terminal event state. */
export function settle(city:City,outcome:Outcome):City {
  const d=tuning.dispatch[outcome]
  return {points:city.points+d.points, resources:bounded(city.resources+d.resources),
    safety:bounded(city.safety+d.safety)}
}

export function handling(type:Vehicle, armor:0|1|2, turbo:boolean){
  const v=tuning.vehicles[type], a=tuning.armor[armor]
  return {maxHp:a.hp, massRatio:a.mass,
    topSpeed:v.speedMps*a.speed*(turbo?tuning.turbo.speed:1),
    acceleration:v.accelMps2*a.acceleration*(turbo?tuning.turbo.acceleration:1)}
}

export function hitByDurian(nowMs:number,inVehicle:boolean,currentExpiryMs:number){
  return inVehicle ? currentExpiryMs : nowMs + tuning.officer.stinkSeconds*1000
}
export function smellSeconds(nowMs:number,expiryMs:number){
  return Math.max(0,Math.ceil((expiryMs-nowMs)/1000))
}
