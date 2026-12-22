// Run with Node 22+ and jsdom available on the module path.
const { JSDOM } = require('jsdom')
const assert = require('node:assert/strict')
const code = require('fs').readFileSync(__dirname + '/../agent-pulse/plugin.js','utf8')
const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
const dom = new JSDOM('<nav data-slot="global-nav"></nav>', { runScripts:'outside-only',url:'https://example.invalid' })
const {window} = dom
const {document} = window
const buttons = () => [...document.querySelectorAll('.agent-pulse-rail-btn')]
const counts = () => buttons().map(n=>[n.dataset.agentProfile,n.dataset.count])
async function test() {
  window.eval('(' + function setup() {
    const day = new Date().setHours(0,0,0,0)/1000
    const agents = ['default','reporter','empty'].map(profile => ({profile,connectionId:'local',label:profile}))
    agents.push({connectionId:'remote',profile:'default',targetProfile:'default',label:'other'})
    for (const agent of agents) {
      const group = document.createElement('div')
      group.dataset.slot='agent-group'
      group.innerHTML='<div data-slot="agent-heading"><button class="portal-agent-chat"></button></div>'
      group.querySelector('button').__reactFiber$mock={memoizedProps:{agent}}
      document.body.append(group)
    }
    window.times={a:[day-60,day+1,day+100],b:[day+35],c:[day+2],d:[],e:[day+5],old:[day-70],new:[day+70],cron:[day+2]}
    const row=(id,profile='default',source='local')=>({id,profile,source,title:'title-'+id,last_active:day+120})
    window.rows=[row('a'),row('b'),row('c','reporter'),row('d','empty'),row('old','empty'),row('cron','empty','cron')]
    window.hermesDesktop={api:async ({connectionId,path})=>{
      const url=new URL(path,'https://example.invalid')
      if(path.startsWith('/api/profiles/')) return {sessions:connectionId==='local'?rows:[row('e')]}
      const id=url.pathname.split('/')[3]
      if(id==='a' && url.searchParams.get('after_row_id')==='0') return {entries:[],pagination:{has_more:true,next_cursor:10}}
      return {entries:times[id].map(timestamp=>({timestamp}))}
    }}
    window.log=[]
    window.ev={}
    window.focused=null
    window.owner=null
    window.host={
      state:{focusedStoredSessionId:{get:()=>focused},focusedSessionOwner:{get:()=>owner}},
      agents:async()=>({agents}),onEvent:(n,f)=>ev[n]=f,request:async()=>[],
      openSession:async(id,{route})=>{log.push([route.connectionId,id]);window.focused=id;window.owner=route},
    }
    window.ctx={setTimeout:window.setTimeout.bind(window),onDispose:f=>window.cleanup=f}

  }.toString() + ')()')
  window.eval(code.replace(/^import .*$/m,'').replace('export default','window.plugin ='))
  window.plugin.register(window.ctx)
  await wait(600)
  const expected=[['local::default','2'],['local::reporter','1'],['remote::default','1']]
  assert.deepEqual(counts(),expected)
  const empty=document.querySelectorAll('.agent-pulse')[2]
  assert.equal(empty.dataset.count,'0')
  empty.closest('button').click()
  assert.equal(empty.dataset.count,'0')
  const click=i=>buttons()[i].click()
  click(0);click(0);click(0);click(2)
  buttons()[0].dispatchEvent(new window.MouseEvent('mouseenter'))
  document.querySelectorAll('.agent-pulse-menu button')[1].click()
  assert.deepEqual(JSON.parse(JSON.stringify(window.log)),[['local','a'],['local','b'],['local','a'],['remote','e'],['local','b']])
  window.rows[1].id='new'
  window.ev['message.complete']()
  await wait(500)
  click(0);click(0)
  assert.equal(window.log.at(-1)[1],'new')
  window.times.c.push(new window.Date().setHours(0,0,0,0)/1000+500)
  window.rows[2].last_active+=500
  window.ev['message.complete']()
  await wait(500)
  assert.deepEqual(counts(),expected)
  window.cleanup()
  window.plugin.register(window.ctx)
  await wait(600)
  assert.deepEqual(counts(),expected)
  const D=window.Date
  window.Date=class extends D{constructor(...args){super(...(args.length?args:[D.now()+86400000]))}}
  window.dispatchEvent(new window.Event('focus'))
  await wait(450)
  assert.equal(buttons().length,0)
  window.cleanup()
  console.log('PASS counts, empty, cron, pagination, stable sort, cycle, cross-machine, menu, stale IDs, restart, midnight')
}
test().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>window.close())
