import {describe,it,expect} from 'vitest'
import {handling,settle,hitByDurian,smellSeconds} from '../src/game/rules'
describe('Solstad',()=>{
 it('changes both meters and clamps them',()=>{
   const base={points:120,resources:90,safety:95}
   expect(settle(base,'caught')).toEqual({points:240,resources:95,safety:100})
   expect(settle(base,'escaped')).toEqual({points:120,resources:82,safety:90})
   expect(settle({points:0,resources:0,safety:1},'escaped').safety).toBe(0)
 })
 it('applies exactly ten seconds only on foot',()=>{
   const end=hitByDurian(137,true,0)
   expect(end).toBe(0)
   const hit=hitByDurian(137,false,end)
   expect(hit).toBe(10137)
   expect(smellSeconds(137,hit)).toBe(10)
   expect(smellSeconds(10136,hit)).toBe(1)
   expect(smellSeconds(10137,hit)).toBe(0)
   expect(hitByDurian(3000,true,hit)).toBe(hit)
   expect(hitByDurian(3000,false,hit)).toBe(13000)
 })
 for(const v of ['car','bike','heli'] as const)for(const turbo of [true,false]){
   it(v+' trades speed for armor, turbo='+turbo,()=>{
     const [a,b,c]=([0,1,2] as const).map(x=>handling(v,x,turbo))
     expect(a.maxHp<b.maxHp&&b.maxHp<c.maxHp).toBe(true)
     expect(a.massRatio<b.massRatio&&b.massRatio<c.massRatio).toBe(true)
     expect(a.topSpeed>b.topSpeed&&b.topSpeed>c.topSpeed).toBe(true)
     expect(a.acceleration>b.acceleration&&b.acceleration>c.acceleration).toBe(true)
   })
 }
})
