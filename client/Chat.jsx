import React,{useEffect,useRef,useState} from 'react'
import {colors} from './cursors.js'

export default function Chat({socket,peers,feed}){
  const [body,setBody]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const log=useRef(null)
  const follow=useRef(true)
  const people=[...new Map(peers.map(p=>[p.id,p])).values()]
  useEffect(()=>{
    if(follow.current)log.current.scrollTop=log.current.scrollHeight
  },[feed])
  function send(e){
    e.preventDefault()
    if(!socket.connected||busy||!body.trim())return
    setBusy(true)
    follow.current=true
    socket.timeout(5000).emit('chat',body,(err,problem)=>{
      setBusy(false)
      setError(err?'Delivery unconfirmed. Check chat before resending.':problem||'')
      if(!err&&!problem)setBody('')
    })
  }
  return <aside className="chat">
    <div className="people">
      <h3>Online · {people.length}</h3>
      {people.map(p=><div key={p.id}>
        <i style={{background:colors[p.id%colors.length]}}/>
        <strong>{p.name}</strong>
        <small>{peers.some(x=>x.key===socket.id&&x.id===p.id)?'You · ':''}{p.owner?'Owner':'Editor'}</small>
      </div>)}
    </div>
    <h3>Room chat</h3>
    <div ref={log} role="log" aria-label="Room messages" onScroll={e=>{
      const box=e.currentTarget
      follow.current=box.scrollHeight-box.scrollTop-box.clientHeight<40
    }}>
      {!feed.some(m=>m.id)&&<p>Start a conversation with your editors.</p>}
      {feed.map((m,i)=>m.event?<div className="event" key={'e'+i}>{m.event}</div>:
        <div className="bubble" key={m.id}>
          <strong>{m.name}</strong> <time>{new Date(m.sent_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time>
          <div>{m.body}</div>
        </div>)}
    </div>
    {error&&<div role="alert">{error}</div>}
    <form onSubmit={send}>
      <input aria-label="Room message" placeholder="Message the room" maxLength={1000} value={body} readOnly={busy} onChange={e=>setBody(e.target.value)}/>
      <button disabled={busy||!body.trim()||!peers.length}>Send</button>
    </form>
  </aside>
}
