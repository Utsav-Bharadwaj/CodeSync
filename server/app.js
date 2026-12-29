import {allowed,production} from './config.js'
import {installAuth} from './auth.js'
import {installAccess} from './access.js'
import express from 'express'
import {randomBytes} from 'node:crypto'

import {fileURLToPath} from 'node:url'

export function createApp(db) {
  const find = async (code,owner) => (await db.query('SELECT code,text,language,version FROM rooms r WHERE code=$1 AND (owner_id=$2 OR EXISTS(SELECT 1 FROM editors e WHERE e.code=r.code AND e.account_id=$2))',[code,owner])).rows[0]
  const app = express()
  app.disable('x-powered-by')
  app.get('/api/health', async (req,res)=>{await db.query('SELECT 1'); res.json({ok:true,database:db.mode})})
  app.use((req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"})
    if(production) res.set('Strict-Transport-Security','max-age=31536000')
    next()
  })
  app.use('/api', (req,res,next)=>{
    res.set('Cache-Control','no-store')
    if(!allowed(req.headers) || (production && req.method!=='GET' && !req.headers.origin))
      return res.status(403).json({error:'Invalid origin'})
    next()
  }, express.json({limit:'1mb'}))
  installAuth(app,db)
  installAccess(app,db)
  app.post('/api/rooms', async (req,res)=>{
    const code = randomBytes(8).toString('hex')
    await db.query("INSERT INTO rooms(code,text,language,version,owner_id) VALUES ($1,'','python',1,$2)",[code,req.user.id])
    res.status(201).json(await find(code,req.user.id))
  })
  app.param('code', async (req,res,next,code)=>{
    if(!/^[a-f0-9]{16}$/.test(code)) return res.status(400).json({error:'Invalid room ID.'})
    req.room = await find(code,req.user.id)
    if(!req.room) return res.status(404).json({error:'Room not found.'})
    next()
  })
  app.get('/api/rooms/:code',(req,res)=>res.json(req.room))
  app.put('/api/rooms/:code',async (req,res)=>{
    const {text, language, version} = req.body ?? {}
    if(typeof text !== 'string' || !['c','cpp','java','javascript','python'].includes(language) || !Number.isSafeInteger(version))
      return res.status(400).json({error:'Invalid room data.'})
    const result = await db.query('UPDATE rooms SET text=$1, language=$2, version=version+1,updated_at=now() WHERE code=$3 AND version=$4 AND owner_id=$5 AND ystate IS NULL',[text,language,req.params.code,version,req.user.id])
    if(!(result.rowCount ?? result.affectedRows))
      return res.status(409).json({error:'Another tab saved changes. Copy your draft before reopening.'})
    res.json({version:version+1})
  })
  app.use(express.static(fileURLToPath(new URL('../client/dist/',import.meta.url))))
  app.use((err,req,res,next)=>{
    const status = err.status || 500
    res.status(status).json({error:status===413?'Document exceeds 1 MB.':'Request failed.'})
  })
  return {app,db}
}
