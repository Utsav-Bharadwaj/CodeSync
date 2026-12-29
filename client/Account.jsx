import {Artwork} from './Workspace.jsx'
import React,{useState} from 'react'

export async function api(path,body){
  const response=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  if(response.status===401 && path==='me') return null
  const data=await response.json()
  if(!response.ok) throw Error(data.error)
  return data
}

export default function Account({onLogin}){
  const [register,setRegister]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function submit(event){
    event.preventDefault()
    const fields=Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try { onLogin(await api(register?'register':'login',fields)) }
    catch(err){ setError(err.message) }
    finally { setBusy(false) }
  }
  return <article className="account">
    <div><small>PERSONAL WORKSPACE</small><h1>Pick up where <br/>you left off<span>.</span></h1>
    <p>Write, run and edit code together in a shared room.</p><Artwork/></div>
    <form key={String(register)} onSubmit={submit}>
      <h2>{register?'Create account':'Sign in'}</h2>
      {register && <label>Display name<input name="name" required maxLength={50} autoComplete="name"/></label>}
      <label>Email<input type="email" name="email" required autoComplete="username"/></label>
      <label>Password<input type="password" name="password" required minLength={12} maxLength={128} placeholder="12–128 characters" autoComplete={register?'new-password':'current-password'}/></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{register?'Create account':'Sign in'} →</button>
      <button className="switch" type="button" disabled={busy} onClick={()=>{setRegister(!register);setError('')}}>{register?'Already registered? Sign in':'New here? Create account'}</button>
    </form>
  </article>
}
