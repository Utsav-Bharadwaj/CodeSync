import React,{useState,useEffect} from 'react'
import {api} from './Account.jsx'

function useRefresh(path){
  const [value,setValue]=useState(null)
  const [error,setError]=useState('')
  const [revision,refresh]=React.useReducer(n=>n+1,0)
  useEffect(()=>{
    let active=true,timer
    async function load(){
      try{
        const data=await api(path)
        if(active){setValue(data);setError('')}
      }catch(e){if(active)setError(e.message)}
      if(active)timer=setTimeout(load,12000)
    }
    load()
    return ()=>{active=false;clearTimeout(timer)}
  },[path,revision])
  return [value,error,refresh]
}

export function Inbox({room,socket}){
  const [items,error,refresh]=useRefresh('access')
  const [notice,setNotice]=useState('')
  const rows=items?.filter(item=>!room||item.code===room)||[]
  async function decide(id,approve){
    try{
      await api('access/decision',{id,approve})
      setNotice(approve?'Edit access granted.':'Request declined.')
      if(approve)socket?.emit('members')
    }catch(e){setNotice(e.message)}
    refresh()
  }
  if(!rows.length&&!notice&&!error)return null
  return <section className="requests">
    <strong>Access requests</strong>
    {rows.length>0&&<p>Confirm the person before approving. Account emails are unverified. Editors can change code and read room chat.</p>}
    {rows.map(item=><div key={item.id}>
      <span>{item.name} ({item.email}) · <code>{item.code}</code></span>
      <button onClick={()=>decide(item.id,true)}>Approve</button>
      <button className="outline" onClick={()=>decide(item.id,false)}>Decline</button>
    </div>)}
    <span role="status">{error||notice}</span>
  </section>
}

export function Lookup({code,openRoom,busy}){
  const [data,error,refresh]=useRefresh('access/'+code)
  const [notice,setNotice]=useState('')
  const [sending,setSending]=useState(false)
  async function ask(){
    setSending(true)
    try{await api('access',{code});setNotice('')}
    catch(e){setNotice(e.message)}
    finally{refresh();setSending(false)}
  }
  const status=data?.status
  return <section className="requests" aria-live="polite">
    <strong>Room {code}</strong>
    {error||(!status?'Checking access…':null)}
    {status==='missing'&&<p>Room not found. Check the ID.</p>}
    {status==='private'&&<><p>This room is private. Requesting edit access shares your name and email with the owner.</p>
      <button disabled={sending} onClick={ask}>Request access</button>{notice}</>}
    {status==='pending'&&<p>Request sent. Waiting for the owner to respond.</p>}
    {status==='declined'&&<p>Request declined. The owner can still add you through Manage editors.</p>}
    {status==='allowed'&&<button disabled={busy} onClick={()=>openRoom(false,code)}>Open room</button>}
  </section>
}
