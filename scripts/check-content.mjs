import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const data = file => JSON.parse(readFileSync(new URL('../src/content/'+file+'.json',import.meta.url),'utf8'))
const {districts,places,suspects}=data('world'), missions=data('missions'), calls=data('dispatch'), balance=data('balance')
const kinds=new Set('inspect talk collect return rescue print tread fingerprint trail listen match count sequence circuit code heliScan land airCollect bikeTrail chaseFoot chaseCar cuff dodge mat radio'.split(' '))
const used = new Set(), sites=new Set(), ids=new Set(), rewards=new Set(), titles=new Set()
function unique(set,x){assert(typeof x==='string' && x.trim() && !set.has(x), 'Empty or duplicate '+x);set.add(x)}
function place(x){assert(Object.hasOwn(places,x), 'Unknown place '+x);sites.add(x)}
for(const x of Object.values(places))assert(Object.hasOwn(districts,x.area)&&x.name)
assert.equal(Object.keys(districts).length,5)
assert.equal(missions.length,20)
let steps=0
for(const [i,m] of missions.entries()){
 unique(ids,m.id);unique(titles,m.title);unique(rewards,m.unlock)
 assert.equal(m.id,'M'+String(i+1).padStart(2,'0'))
 assert(m.brief && m.closingLine && m.points>0 && m.objectives.length>=4)
 if(m.suspect!==null)assert(Object.hasOwn(suspects,m.suspect))
 if(m.boss!==undefined)assert(m.boss===true&&m.suspect&&m.objectives.some(o=>o.kind==='cuff'),m.id+' boss')
 for(const o of m.objectives){
   place(o.place);assert(o.instruction && kinds.has(o.kind),m.id+' '+o.kind)
   if(['chaseFoot','chaseCar','cuff'].includes(o.kind))assert(m.suspect)
   used.add(o.kind); steps++
 }
}
assert.deepEqual(used,kinds)
assert.equal(calls.length,10)
for(const a of calls){
 unique(ids,a.id);place(a.place)
 assert(Object.hasOwn(suspects,a.suspect)&&a.message&&a.loot&&['car','foot'].includes(a.escape))
 assert(a.escape==='car'?['car','van','mc','moped'].includes(a.ride):a.ride===undefined,a.id+' ride')
}
assert.deepEqual(new Set(calls.map(x=>x.suspect)),new Set(Object.keys(suspects)))
assert.equal(balance.officer.stinkSeconds,10)
assert.equal(balance.dispatch.caught.points,120)
assert(balance.dispatch.escaped.safety<0&&balance.dispatch.escaped.resources<0)
console.log(missions.length,'cases,',steps,'steps,',used.size,'objective types,',calls.length,'alerts,',sites.size,'locations used')
