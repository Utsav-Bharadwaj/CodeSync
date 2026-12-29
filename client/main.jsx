import {Dashboard,TopBar,RoomBar} from './Workspace.jsx'
import './style.css'
import './theme.css'
import Console from './Console.jsx'
import Account,{api} from './Account.jsx'
import React, {useState} from 'react'
import {createRoot} from 'react-dom/client'


const Live = React.lazy(()=>import('./Live.jsx'))
const Editor = React.lazy(() => import('./Editor.jsx'))
const languages = {python:'Python', javascript:'JavaScript', java:'Java', c:'C', cpp:'C++'}

function App() {
  const [theme,setTheme]=useState(()=>{try{return localStorage.getItem('ui:theme')==='light'?'light':'dark'}catch{return 'dark'}})
  React.useLayoutEffect(()=>{document.documentElement.dataset.theme=theme},[theme])
  const [room, setRoom] = useState(null)
  const [id, setId] = useState('')
  const [message, setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const [dirty,setDirty] = useState(false)
  const [user,setUser]=useState(undefined)
  const [history,setHistory]=useState([])
  React.useEffect(()=>{api('me').then(setUser).catch(()=>setUser(null))},[])
  React.useEffect(()=>{
    if(!user || room) return
    let active=true
    api('rooms').then(rows=>{if(active)setHistory(rows)}).catch(err=>{if(active)setMessage(err.message)})
    return ()=>{active=false}
  },[user,room])
  async function logout(){
    try {
      await api('logout',{})
      location.reload()
    } catch {setMessage('Sign out failed. Please retry.')}
  }
  const draft = React.useRef(null)

  React.useEffect(()=>{
    if(!dirty) return
    function warn(e){ e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])

  async function request(path, options) {
    const response = await fetch('/api/rooms'+path,{...options,signal:AbortSignal.timeout(10000)})
    const data = await response.json()
    if(!response.ok) throw new Error(data.error)
    return data
  }

  async function openRoom(create,input=id,claim=false) {
    setBusy(true)
    const code = input.trim().toLowerCase()
    try {
      let data
      if(claim) data=await api("import",{code})
      else if(create) data = await request('',{method:'POST'})
      else if(/^[a-f0-9]{8}$/.test(code)) {
        const text = localStorage.getItem('codesync:'+code)
        if(text===null) throw new Error('Local room missing. Use the original browser.')
        data = {code,text,language:localStorage.getItem('language:'+code)||'python',local:true}
      } else if(/^[a-f0-9]{16}$/.test(code)) data = await request('/'+code)
      else throw new Error('Enter a 16-character server ID or an 8-character local ID.')
      draft.current = {...data}
      setRoom(data)
      setId(data.code)
      setMessage('')
    } catch(error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  async function save() {
    const current = draft.current
    if(current.saving) return
    current.saving = true
    try {
      while(current.pending) {
        const {code,text,language,version} = current
        if(current.local) {
          localStorage.setItem('codesync:'+code,text)
          localStorage.setItem('language:'+code,language)
        } else {
          const result = await request('/'+code,{
            method:'PUT',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({text,language,version})
          })
          current.version = result.version
        }
        current.pending = current.text!==text || current.language!==language
      }
      setMessage(current.local?'Saved in this browser':'Saved to server')
      setDirty(false)
    } catch(error) {
      setMessage('Unsaved. '+error.message)
    } finally { current.saving = false }
  }

  function update(changes) {
    const current = draft.current
    Object.assign(current,changes,{pending:true})
    setDirty(true)
    setMessage('Saving…')
    clearTimeout(current.timer)
    current.timer = setTimeout(save,250)
  }

  function leave(){
    const current = draft.current
    if(current.saving) return
    if(current.pending && !window.confirm('Discard unsaved changes and leave?')) return
    clearTimeout(current.timer)
    setDirty(false)
    setRoom(null)
    setMessage('')
  }

  return <main>
    <TopBar user={!room&&user} busy={busy} logout={logout} theme={theme} setTheme={setTheme}/>
    {user===undefined ? <p>Loading…</p> : !user ? <Account onLogin={setUser}/> : room && !room.local ? <React.Suspense fallback={<p>Connecting…</p>}><Live theme={theme} room={room} leave={leave} languages={languages}/></React.Suspense> : room ? <section>
      <RoomBar room={room} disabled={dirty && message==='Saving…'} leave={leave}/>
      <div className="panel">
        <div className="toolbar">
          <label htmlFor="language">Language</label>
          <select id="language" value={room.language} onChange={e => {const language=e.target.value; setRoom({...room,language}); update({language})}}>
            {Object.entries(languages).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <React.Suspense fallback={<p>Loading editor…</p>}>
          <Editor theme={theme} key={room.code} initialText={room.text} language={room.language} onEdit={text=>update({text})}/>
        </React.Suspense>
        <Console language={room.language} read={()=>draft.current.text}/>
      </div>
    </section> : <Dashboard {...{user,history,openRoom,busy,id,setId,languages,message}}/>}
    {room&&    <p role="status">{message} {dirty && message.startsWith('Unsaved') && <button onClick={save}>Retry save</button>}</p>}
  </main>
}
createRoot(document.getElementById('root')).render(<App/>)
