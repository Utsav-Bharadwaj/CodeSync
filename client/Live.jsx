import {Inbox} from './Access.jsx'
import {RoomBar} from './Workspace.jsx'
import Console from './Console.jsx'
import Chat from './Chat.jsx'
import React,{useEffect,useState} from 'react'
import {io} from 'socket.io-client'
import * as Y from 'yjs'
import Editor from './Editor.jsx'

export default function Live({room,languages,leave,theme}){
  const [chat,setChat]=useState(true)
  const [doc]=useState(()=>new Y.Doc())
  const [socket]=useState(()=>io({path:'/api/live',auth:{code:room.code},transports:['websocket'],autoConnect:false,forceNew:true}))
  const [language,setLanguage]=useState('')
  const [owner,setOwner]=useState(false)
  const [status,setStatus]=useState('Connecting…')
  const [members,setMembers]=useState([])
  const [notice,setNotice]=useState('')
  const [peers,setPeers]=useState([])
  const [feed,setFeed]=useState([])
  const [dirty,setDirty]=useState(false)
  useEffect(()=>{
    let pending=[],timer,online=false,sending=false,epoch=0
    const settings=doc.getMap('settings')
    settings.observe(()=>setLanguage(settings.get('language')))
    function flush(){
      if(!online||sending||!pending.length)return
      const count=pending.length, generation=epoch
      sending=true
      socket.timeout(8000).emit('edit',Y.mergeUpdates(pending),(err,problem)=>{
        if(generation!==epoch)return
        sending=false
        if(err){timer=setTimeout(flush,1000);return setStatus('Retrying…')}
        if(problem)return setStatus(problem)
        pending.splice(0,count)
        if(pending.length)flush()
        else {setDirty(false);setStatus('Live · Saved')}
      })
    }
    doc.on('update',(bytes,origin)=>{
      if(origin===socket)return
      pending.push(bytes)
      setDirty(true)
      setStatus(online?'Saving…':'Offline · Unsaved')
      clearTimeout(timer)
      timer=setTimeout(flush,100)
    })
    const append=m=>setFeed(items=>[...items.slice(-199),m])
    socket.on('history',setFeed)
    socket.on('message',append)
    socket.on('presence',(list,event)=>{
      setPeers(list)
      if(event)append({event})
    })
    socket.on('ready',(state,isOwner)=>{
      Y.applyUpdate(doc,new Uint8Array(state),socket)
      setOwner(isOwner)
      if(isOwner)socket.emit('members')
      online=true
      setStatus(pending.length?'Saving…':'Live · Saved')
      flush()
    })
    socket.on('list',setMembers)
    socket.on('change',bytes=>Y.applyUpdate(doc,new Uint8Array(bytes),socket))
    socket.on('problem',setStatus)
    socket.on('connect_error',err=>setStatus(socket.active?'Reconnecting…':err.message))
    socket.on('disconnect',reason=>{
      setPeers([])
      online=false
      sending=false
      epoch++
      setStatus(reason==='io server disconnect'?'Access ended. Copy any unsaved work.':'Reconnecting…')
    })
    socket.connect()
    return ()=>{clearTimeout(timer);socket.removeAllListeners();socket.disconnect();doc.destroy()}
  },[])
  useEffect(()=>{
    if(!dirty)return
    const warn=e=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function share(email,remove){
    if(!socket.connected)return setNotice('Reconnect first.')
    socket.timeout(5000).emit('share',email,remove,(err,msg)=>{
      setNotice(err?'Request timed out.':msg||(remove?'Access removed.':'Editor added. They can now open this room from My rooms.'))
      socket.emit('members')
    })
  }
  return <section>
    <RoomBar room={room} chat={chat} toggle={()=>setChat(!chat)} leave={()=>{if(!dirty||confirm('Leave and discard unsaved edits?'))leave()}}/>
    {owner && <Inbox room={room.code} socket={socket}/> }
    {owner && <details className="sharing"><summary>Manage editors ({members.length})</summary>
      <form onSubmit={e=>{e.preventDefault();share(e.target.elements.email.value,false)}}>
        <label>Registered email<input name="email" type="email" required placeholder="Editor’s registered email"/></label>
        <button>Grant edit access</button>
      </form>
      {members.map(m=><p key={m.id}>{m.email} <button onClick={()=>share(m.email,true)}>Remove</button></p>)}
      <p role="status">{notice}</p>
    </details>}
    <p role="status">{status}</p>
    {language && <div className={chat?'collab':'collab focus'}><div className="panel">
      <div className="toolbar"><label htmlFor="language">Language</label>
        <select id="language" value={language} onChange={e=>doc.getMap('settings').set('language',e.target.value)}>
          {Object.entries(languages).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select><small>{owner?'Owner':'Editor'}</small>
      </div>
      <Editor theme={theme} socket={socket} peers={peers} language={language} shared={doc.getText('code')} initialText={doc.getText('code').toString()}/>
      <Console language={language} read={()=>doc.getText('code').toString()}/>
    </div><Chat socket={socket} peers={peers} feed={feed}/></div>}
  </section>
}
