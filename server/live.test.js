import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import * as Y from 'yjs'
import {connect} from './database.js'
import {createApp} from './app.js'
import {attach} from './live.js'

test('two editors merge independent edits, reconnect and lose revoked access',{timeout:12000},async t=>{
  const db=await connect('memory://')
  const {app}=createApp(db)
  const server=app.listen(0,'127.0.0.1')
  const hub=attach(server,app,db)
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  t.after(async()=>{await hub.close();await db.end()})
  const accounts=['alice','bob']
  for(const name of accounts){
    await db.query("INSERT INTO accounts(name,email,salt,verifier) VALUES($1,$2,'test','test')",[name,name+'@example.test'])
  }
  const {createHash}=await import('node:crypto')
  const code='1234567890abcdef'
  await db.query("INSERT INTO rooms(code,text,language,version,owner_id) VALUES($1,'','python',1,1)",[code])
  const peers=[]
  for(const id of [1,2]){
    const key=String(id).repeat(64)
    await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(key).digest('hex'),id])
    const socket=io(url,{path:'/api/live',transports:['websocket'],auth:{code},forceNew:true,autoConnect:false,extraHeaders:{Origin:url,Cookie:'codesync='+key}})
    peers.push(socket)
    t.after(()=>socket.disconnect())
  }
  const [a,b]=peers
  const join=async s=>(await once(s.connect(),'ready'))[0]
  const x=new Y.Doc(),y=new Y.Doc()
  Y.applyUpdate(x,await join(a))
  await once(b.connect(),'connect_error')
  assert.equal(await a.emitWithAck('share','bob@example.test',false),null)
  const joined=once(a,'presence')
  Y.applyUpdate(y,await join(b))
  const [present,notice]=await joined
  assert.equal(notice,'bob joined')
  assert.equal(present.length,2)
  assert.equal(present[0].owner,true)
  assert.equal(await b.emitWithAck('chat','   '),'Use 1–1000 characters.')
  const incoming=once(a,'message')
  assert.equal(await b.emitWithAck('chat','hello room'),null)
  const [message]=await incoming
  assert.equal(message.body,'hello room')
  assert.equal(message.name,'bob')
  const cursor=once(a,'cursor')
  b.emit('cursor',{item:null})
  const [key,position]=await cursor
  assert.equal(key,b.id)
  assert.equal(position.tname,'code')
  const left=once(a,'change'),right=once(b,'change')
  x.getText('code').insert(0,'alpha')
  y.getText('code').insert(0,'beta')
  y.getMap('settings').set('language','java')
  await Promise.all([a.emitWithAck('edit',Y.encodeStateAsUpdate(x)),b.emitWithAck('edit',Y.encodeStateAsUpdate(y))])
  Y.applyUpdate(x,(await left)[0])
  Y.applyUpdate(y,(await right)[0])
  const text=x.getText('code').toString()
  assert.match(text,/^(alphabeta|betaalpha)$/)
  assert.equal(text,y.getText('code').toString())
  assert.equal(x.getMap('settings').get('language'),'java')
  const departed=once(a,'presence')
  b.disconnect()
  assert.equal((await departed)[1],'bob left')
  const rejoined=once(a,'presence')
  const replay=once(b,'history')
  const z=new Y.Doc()
  Y.applyUpdate(z,await join(b))
  assert.equal(z.getText('code').toString(),text)
  assert.equal((await replay)[0][0].body,'hello room')
  assert.equal((await rejoined)[0].length,2)
  const removed=once(a,'presence')
  const gone=once(b,'disconnect')
  assert.equal(await a.emitWithAck('share','bob@example.test',true),null)
  await gone
  assert.equal((await removed)[0].length,1)
  assert.equal(hub.sockets.adapter.rooms.get(code).size,1)
  assert.equal(await a.emitWithAck('chat','owner only'),null)
  await once(b.connect(),'connect_error')
  assert.equal((await db.query('SELECT text FROM rooms')).rows[0].text,text)
})
