// Only attach after the session and room permissions have been checked.
export async function joinSocial(io,socket,db,run,owner) {
  const {code,id,name}=socket.data
  const history=await db.query(`SELECT m.id,a.name,m.body,m.sent_at FROM messages m
    JOIN accounts a ON a.id=m.author WHERE m.code=$1 ORDER BY m.id DESC LIMIT 100`,[code])
  if(!socket.connected)return false
  const peers=()=>[...(io.sockets.adapter.rooms.get(code)||[])].map(key=>io.sockets.sockets.get(key)?.data.person).filter(Boolean)
  const joined=!peers().some(p=>p.id===id)
  const person={id,name,owner,key:socket.id}
  socket.data.person=person
  socket.join(code)
  socket.emit('history',history.rows.reverse())
  io.to(code).emit('presence',peers(),joined?name+' joined':'')
  socket.on('disconnect',()=>{
    const remaining=peers()
    io.to(code).emit('presence',remaining,remaining.some(p=>p.id===id)?'':name+' left')
  })
  let lastSent=0
  socket.on('chat',(value,ack)=>{
    if(typeof ack!=='function')return
    if(typeof value!=='string'||!value.trim()||value.length>1000)return ack('Use 1–1000 characters.')
    if(Date.now()-lastSent<300)return ack('Please wait a moment.')
    lastSent=Date.now()
    run(async()=>{
      const {rows}=await db.query('INSERT INTO messages(code,author,body) VALUES($1,$2,$3) RETURNING id,body,sent_at',[code,id,value.trim()])
      io.to(code).emit('message',{...rows[0],name})
      ack(null)
    })
  })
  let lastCursor=0
  socket.on('cursor',pos=>{
    if(Date.now()-lastCursor<25)return
    const item=pos?.item
    if(item!==null && (!Number.isSafeInteger(item?.client)||!Number.isSafeInteger(item?.clock)||item.client<0||item.clock<0))return
    lastCursor=Date.now()
    person.position={tname:'code',item:item&&{client:item.client,clock:item.clock},assoc:0}
    socket.to(code).emit('cursor',socket.id,person.position)
  })
  return true
}
