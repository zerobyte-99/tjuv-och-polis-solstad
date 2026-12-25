import {it,expect} from 'vitest'
import {anchors,pads,badges,secrets,city} from '../src/world/layout'
import {findPath,open,snap,pathLength} from '../src/world/nav'
it('connects every anchor, pad, badge and secret',()=>{
  const bad:string[]=[]
  for(const mode of ['foot','drive'] as const){
    for(const [k,p] of [...Object.entries(anchors),...Object.entries(pads)]){
      if(!open(p!,mode)) bad.push(mode+' closed '+k)
      const path=findPath(anchors.station,p!,mode); if(!path.length) bad.push(mode+' unreachable '+k)
    }
  }
  for(const b of [...badges,...secrets]) if(!open(b,'foot')||!findPath(anchors.station,b,'foot').length) bad.push('badge '+b.id+' '+JSON.stringify(snap(b,'foot')))
  expect(bad).toEqual([])
  const p=findPath({x:-196,z:-184},{x:184,z:184},'drive'); console.log('across m',pathLength({x:-196,z:-184},p),city.solids.length,city.trees.length,city.props.length)
})
