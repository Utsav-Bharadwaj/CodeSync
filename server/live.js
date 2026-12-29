import {allowed} from './config.js'
import {joinSocial} from './social.js'
import {Server} from 'socket.io'
import * as Y from 'yjs'

export function attach(server,app,db){
  const io=new Server(server,{path:'/api/live',transports:['websocket'],maxHttpBufferSize:4000000,
    allowRequest(req,done){
      done(null,allowed(req.headers,true))
    }})
  app.locals.io=io
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0]
  const access=(code,token)=>one(`SELECT r.*,a.id,a.name,s.expires FROM rooms r
    JOIN sessions s ON s.digest=$2 AND s.expires>now()
    JOIN accounts a ON a.id=s.account_id
    WHERE r.code=$1 AND (r.owner_id=a.id OR EXISTS(SELECT 1 FROM editors e WHERE e.code=r.code AND e.account_id=a.id))`,[code,token])
  const queues=new Map()
  function enqueue(code,task){
    const next=(queues.get(code)||Promise.resolve()).then(task).catch(()=>{})
    queues.set(code,next)
    next.then(()=>{if(queues.get(code)===next) queues.delete(code)})
  }
  io.use(async(socket,next)=>{
    const {code}=socket.handshake.auth
    const token=app.locals.token(socket.request)
    try{
      if(typeof code==='string' && /^[a-f0-9]{16}$/.test(code)){
        const row=await access(code,token)
        if(row){socket.data={code,token,id:row.id,name:row.name,expires:row.expires};return next()}
      }
    }catch{}
    next(new Error('Sign in again or ask the owner for access.'))
  })
  io.on('connection',socket=>{
    const {code,token,id,expires}=socket.data
    socket.join('session:'+token)
    const expiry=setTimeout(()=>socket.disconnect(true),new Date(expires)-Date.now())
    socket.on('disconnect',()=>clearTimeout(expiry))
    function run(task){
      enqueue(code,async()=>{
        if(!socket.connected)return
        try{
          const row=await access(code,token)
          if(!row)return socket.disconnect(true)
          await task(row)
        }catch{socket.emit('problem','Sync failed. Copy your draft before reopening.')}
      })
    }
    run(async row=>{
      let bytes=row.ystate
      if(!bytes){
        const doc=new Y.Doc()
        doc.getText('code').insert(0,row.text.replace(/\r\n?/g,'\n'))
        doc.getMap('settings').set('language',row.language)
        bytes=Buffer.from(Y.encodeStateAsUpdate(doc))
        doc.destroy()
        const saved=await one('UPDATE rooms SET ystate=$1 WHERE code=$2 AND version=$3 AND ystate IS NULL RETURNING code',[bytes,code,row.version])
        if(!saved)return socket.disconnect(true)
      }
      if(!socket.connected)return
      if(!await joinSocial(io,socket,db,run,row.owner_id===id))return
      socket.emit('ready',bytes,row.owner_id===id)
    })
    socket.on('edit',(bytes,ack)=>run(async row=>{
      if(!Buffer.isBuffer(bytes)||typeof ack!=='function')return socket.disconnect(true)
      const doc=new Y.Doc()
      try{
        Y.applyUpdate(doc,row.ystate)
        Y.applyUpdate(doc,bytes)
        const text=doc.getText('code').toString()
        const language=doc.getMap('settings').get('language')
        const state=Buffer.from(Y.encodeStateAsUpdate(doc))
        if(state.length>3500000||Buffer.byteLength(text)>1048576||!['python','java','javascript','c','cpp'].includes(language))
          return ack('Invalid language or room size limit reached.')
        const saved=await one('UPDATE rooms SET text=$1,language=$2,ystate=$3,version=version+1,updated_at=now() WHERE code=$4 AND version=$5 RETURNING code',[text,language,state,code,row.version])
        if(!saved)return ack('Retry your changes.')
        socket.to(code).emit('change',bytes)
        ack(null)
      }finally{doc.destroy()}
    }))
    socket.on('members',()=>run(async row=>{
      if(row.owner_id===id) socket.emit('list',(await db.query('SELECT a.id,a.name,a.email FROM accounts a JOIN editors e ON a.id=e.account_id WHERE e.code=$1',[code])).rows)
    }))
    socket.on('share',(email,remove,ack)=>run(async row=>{
      if(typeof ack!=='function')return
      if(row.owner_id!==id||typeof email!=='string')return ack('Owner access required.')
      const member=await one('SELECT id FROM accounts WHERE email=$1',[email.trim().toLowerCase()])
      if(!member||member.id===id)return ack('Enter another registered account’s email.')
      if(remove){
        await db.query('DELETE FROM editors WHERE code=$1 AND account_id=$2',[code,member.id])
        for(const peer of await io.in(code).fetchSockets())if(peer.data.id===member.id)peer.disconnect(true)
      }else await db.query('WITH cleared AS (DELETE FROM access_requests WHERE code=$1 AND account_id=$2) INSERT INTO editors VALUES($1,$2) ON CONFLICT DO NOTHING',[code,member.id])
      ack(null)
    }))
  })
  return io
}
