import {production} from './config.js'
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'

const derive=promisify(scrypt)
const hash=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
const digest=value=>createHash('sha256').update(value).digest('hex')
const cookie={secure:production,httpOnly:true,sameSite:'strict',path:'/api'}
const lifetime=7*24*3600000

export function installAuth(app,db){
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0]
  const profile=({id,name,email})=>({id,name,email})
  const token=req=>digest(req.headers.cookie?.match(/(?:^|; *)codesync=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
  app.locals.token=token
  const revoke=async req=>{app.locals.io?.in('session:'+token(req)).disconnectSockets(true); await db.query('DELETE FROM sessions WHERE digest=$1 OR expires<=now()',[token(req)])}
  let attempts=0
  setInterval(()=>{attempts=0},60000).unref()
  for(const action of ['register','login']){
    app.post('/api/'+action,async(req,res)=>{
      if(++attempts>20) return res.status(429).json({error:'Please wait one minute before trying again.'})
      const body=req.body || {}
      const email=typeof body.email==='string'?body.email.trim().toLowerCase():''
      const name=typeof body.name==='string'?body.name.trim():''
      const {password}=body
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=='string'||password.length<12||password.length>128)
        return res.status(400).json({error:'Enter a valid email and a password of 12–128 characters.'})
      let user
      if(action==='register'){
        if(!name||name.length>50) return res.status(400).json({error:'Enter a display name of up to 50 characters.'})
        const salt=randomBytes(16).toString('hex')
        const verifier=(await hash(password,salt)).toString('hex')
        user=await one('INSERT INTO accounts(name,email,salt,verifier) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id,name,email',[name,email,salt,verifier])
        if(!user) return res.status(409).json({error:'Email already registered. Sign in instead.'})
      } else {
        user=await one('SELECT * FROM accounts WHERE email=$1',[email])
        const candidate=await hash(password,user?.salt || '0'.repeat(32))
        if(!user||!timingSafeEqual(candidate,Buffer.from(user.verifier,'hex')))
          return res.status(401).json({error:'Incorrect email or password.'})
      }
      await revoke(req)
      const value=randomBytes(32).toString('hex')
      await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '7 days')",[digest(value),user.id])
      res.cookie('codesync',value,{...cookie,maxAge:lifetime}).json(profile(user))
    })
  }
  app.post('/api/logout',async(req,res)=>{
    await revoke(req)
    res.clearCookie('codesync',cookie).json({ok:true})
  })
  app.use('/api',async(req,res,next)=>{
    req.user=await one('SELECT a.id,a.name,a.email FROM accounts a JOIN sessions s ON a.id=s.account_id WHERE s.digest=$1 AND expires>now()',[token(req)])
    if(!req.user) return res.status(401).json({error:'Sign in to access your rooms.'})
    next()
  })
  app.get('/api/me',(req,res)=>res.json(req.user))
  app.get('/api/rooms',async(req,res)=>res.json((await db.query('SELECT code,language,updated_at FROM rooms r WHERE owner_id=$1 OR EXISTS(SELECT 1 FROM editors e WHERE e.code=r.code AND e.account_id=$1) ORDER BY updated_at DESC',[req.user.id])).rows))
  if(!production) app.post('/api/import',async(req,res)=>{
    const code=req.body?.code
    if(typeof code!=='string'||!/^[a-f0-9]{16}$/.test(code)) return res.status(400).json({error:'Invalid room ID.'})
    const room=await one('UPDATE rooms SET owner_id=$1,updated_at=now() WHERE code=$2 AND owner_id IS NULL RETURNING code,text,language,version',[req.user.id,code])
    if(!room) return res.status(404).json({error:'No unclaimed room with that ID.'})
    res.json(room)
  })
}
