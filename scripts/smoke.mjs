import assert from 'node:assert/strict'
const base = new URL(process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:4567/')
async function get(path) {
  const url = new URL(path,base)
  assert.equal(url.origin,base.origin,'Unexpected remote asset')
  const r = await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error'})
  assert.equal(r.status,200, path)
  return r
}
assert.equal((await (await get('/healthz')).text()).trim(),'ok')
const html = await (await get('/')).text()
assert.match(html,/<html[^>]+lang=["']sv["']/i)
const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>m[1]).filter(x=>!x.startsWith('data:'))
assert(assets.some(x=>x.endsWith('.js')), 'No production entry script')
for(const a of assets){
  const res=await get(a)
  if(a.endsWith('.js')) assert.match(res.headers.get('content-type')||'',/javascript/)
  assert((await res.arrayBuffer()).byteLength>0)
}
console.log('OK /healthz, Swedish index and', assets.length, 'linked assets at',base.origin)
