import {Inbox,Lookup} from './Access.jsx'
import React,{useState} from 'react'
import {Sun,Moon,Plus,Search,Star,LogOut,ArrowUpRight,Copy,Check,CodeXml,PanelsTopLeft,MessagesSquare,ArrowLeft,FolderOpen} from 'lucide-react'

export function Appearance({theme,setTheme}){
  const next=theme==='dark'?'light':'dark'
  return <button className="icon" title={'Switch to '+next+' mode'} aria-label={'Switch to '+next+' mode'} onClick={()=>{
    setTheme(next)
    try{localStorage.setItem('ui:theme',next)}catch{}
  }}>{theme==='dark'?<Sun/>:<Moon/>}</button>
}

export function Artwork(){
  return <svg aria-hidden="true" viewBox="0 0 380 206" className="art" fill="none">
    <defs>
      <linearGradient id="glass" x2="1" y2="1"><stop stopColor="#70ffd3" stopOpacity=".42"/><stop offset="1" stopColor="#0a3537" stopOpacity=".95"/></linearGradient>
      <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="currentColor" opacity=".3"/></pattern>
    </defs>
    <rect width="380" height="205" fill="url(#dots)"/>
    <g stroke="currentColor" strokeLinejoin="round">
      <path d="M12 135h56l64-35M265 88l52-30h47M230 139l62 34h67" strokeDasharray="4 4"/>
      {[82,48,14].map((y,i)=><g key={y} transform={'translate(190 '+y+')'} stroke={['#9981ff','#47b5bb','#77fbd0'][i]}>
        <path d="M-106 53v9l106 53 106-53v-9L0 106Z" fill="#153043"/>
        <path d="M0 0 106 53 0 106-106 53Z" fill={i===2?'url(#glass)':i?'#123a47':'#282550'}/>
        <path d="M0 9 88 53 0 97-88 53Z" opacity=".55"/>
      </g>)}
      <path d="M165 58l-14 14 27 3m36-20 16 5-12 13m-17-28-19 41" stroke="#abffe6" strokeWidth="5" strokeLinecap="round"/>
      {[[12,135],[364,58],[359,173],[78,42],[320,122]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3" fill="currentColor"/>)}
    </g>
  </svg>
}

export function RoomBar({room,leave,disabled,chat,toggle}){
  const [copied,setCopied]=useState('')
  async function copy(){
    try{await navigator.clipboard.writeText(room.code);setCopied('Copied')}
    catch{setCopied('Select the ID to copy')}
    setTimeout(()=>setCopied(''),2200)
  }
  return <header className="roomBar">
    <button disabled={disabled} onClick={leave}><ArrowLeft/>Rooms</button>
    <code>{room.code}</code>
    <button aria-label="Copy room ID" title="Copy room ID" onClick={copy}>{copied==='Copied'?<Check/>:<Copy/>}{copied}</button>
    {toggle&&<button aria-pressed={chat} onClick={toggle}><MessagesSquare/>Chat</button>}
  </header>
}

export function Dashboard({user,history,openRoom,busy,id,setId,languages,message}){
  const key='ui:pins:'+user.id
  const [pins,setPins]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))||[]}catch{return []}})
  const [query,setQuery]=useState('')
  const [starred,setStarred]=useState(false)
  const [lang,setLang]=useState('')
  const [show,setShow]=useState(false)
  const [lookup,setLookup]=useState('')
  const search=query.trim().toLowerCase()
  const exact=/^[a-f0-9]{16}$/.test(search)&&!history.some(r=>r.code===search)
  function submit(e){
    e.preventDefault()
    const code=id.trim().toLowerCase()
    if(/^[a-f0-9]{16}$/.test(code)&&!history.some(r=>r.code===code))setLookup(code)
    else openRoom(false)
  }
  function pin(code){
    const next=pins.includes(code)?pins.filter(x=>x!==code):[code,...pins]
    setPins(next)
    try{localStorage.setItem(key,JSON.stringify(next))}catch{}
  }
  const rows=history.filter(r=>(!lang||lang===r.language)&&(!starred||pins.includes(r.code))&&
    (r.code+' '+languages[r.language]).toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="desk">
    <div className="hero">
      <div><small>WORKSPACE</small><h1>Welcome, {user.name.split(' ')[0]}<span>.</span></h1>
      <p>Start a private room or pick up a recent project.</p>
      <div className="actions"><button disabled={busy} onClick={()=>openRoom(true)}><Plus/>New room</button>
      <button className="outline" aria-expanded={show} onClick={()=>setShow(!show)}><FolderOpen/>Open by ID</button></div></div>
      <Artwork/>
    </div>
    {show&&<form className="lookup" onSubmit={submit}>
      <label>Room ID<input autoFocus required placeholder="Enter a room ID" value={id} onChange={e=>{setLookup('');setId(e.target.value)}}/></label>
      <button disabled={busy}>Open room</button>
      {['127.0.0.1','localhost'].includes(location.hostname)&&<details><summary>Import a room created before accounts</summary>
        <p>Enter the 16-character ID above to claim an unowned room. For an eight-character browser draft, use Open room in its original browser.</p>
        <button type="button" disabled={busy} onClick={()=>openRoom(false,id,true)}>Import room</button>
      </details>}
    </form>}
    {show&&lookup&&<Lookup key={lookup} {...{code:lookup,openRoom,busy}}/>}
    <Inbox/>
    {message&&<p role="alert">{message}</p>}
    <div className="filters">
      <button aria-pressed={!starred} onClick={()=>setStarred(false)}><PanelsTopLeft/>My rooms</button>
      <button aria-pressed={starred} onClick={()=>setStarred(true)}><Star/>Starred</button>
      <label><Search/><input aria-label="Search rooms" type="search" placeholder="Search rooms" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <select aria-label="Filter by language" value={lang} onChange={e=>setLang(e.target.value)}>
        <option value="">All languages</option>
        {Object.entries(languages).map(([v,n])=><option key={v} value={v}>{n}</option>)}
      </select>
    </div>
    <div className="cards">{rows.map(r=><div className="roomCard" key={r.code}>
      <button className="roomLink" disabled={busy} onClick={()=>openRoom(false,r.code)}>
        <span className={'badge '+r.language}><CodeXml/>{languages[r.language]}</span>
        <code>{r.code}</code>
        <time>Edited {new Date(r.updated_at).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</time><ArrowUpRight/>
      </button>
      <button className="icon" title="Star room" aria-label={'Star '+r.code} aria-pressed={pins.includes(r.code)} onClick={()=>pin(r.code)}><Star fill={pins.includes(r.code)?'currentColor':'none'}/></button>
    </div>)}</div>
    {exact&&(!show||lookup!==search)&&<Lookup key={search} {...{code:search,openRoom,busy}}/>}
    {!exact&&!rows.length&&<div className="empty"><FolderOpen/><h2>{query||lang?'No matching rooms':starred?'No starred rooms':'Your first room starts here'}</h2>
    {query||lang?<button onClick={()=>{setQuery('');setLang('')}}>Clear filters</button>:starred?'Select the star on a room to keep it here.':'Select New room to open the editor.'}</div>}
  </div>
}
export function TopBar({user,logout,theme,setTheme,busy}){
  return <header className="top"><strong><CodeXml/>CodeSync</strong>
    <Appearance theme={theme} setTheme={setTheme}/>
    {user&&<><span className="avatar" title={user.email}>{user.name.slice(0,1).toUpperCase()}</span><button disabled={busy} onClick={logout}><LogOut/>Sign out</button></>}
  </header>
}
