import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
process.env.NODE_ENV='production'
process.env.APP_ORIGIN='https://demo.example.test'
const {allowed,publicOrigin}=await import('./config.js')
const {createApp}=await import('./app.js')
const {connect}=await import('./database.js')
test('HTTPS origin enforcement, session flags and disabled legacy imports',async t=>{
  const headers={host:'demo.example.test',origin:process.env.APP_ORIGIN}
  assert.throws(()=>publicOrigin({APP_ORIGIN:'http://demo.example.test'}))
  assert.equal(allowed(headers,true),true)
  assert.equal(allowed({...headers,origin:'https://other.example.test'},true),false)
  assert.equal(allowed({host:headers.host},true),false)
  const db=await connect('memory://')
  const {app}=createApp(db)
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{server.close();await db.end()})
  const http=await import('node:http')
  function send(path,origin,cookie=''){
    return new Promise((resolve,reject)=>{
      const req=http.request({host:'127.0.0.1',port:server.address().port,path,method:'POST',
        headers:{...headers,origin,cookie,'Content-Type':'application/json'}},res=>{res.resume();resolve(res)})
      req.on('error',reject)
      req.end(JSON.stringify({email:'demo@example.test',password:'demo-only-123456',name:'Demo'}))
    })
  }
  assert.equal((await send('/api/register','https://other.example.test')).statusCode,403)
  const result=await send('/api/register',headers.origin)
  assert.equal(result.statusCode,200)
  const cookie=result.headers['set-cookie'][0]
  for(const flag of ['Secure','HttpOnly','SameSite=Strict'])assert.ok(cookie.includes(flag))
  assert.equal((await send('/api/import',headers.origin,cookie.split(';')[0])).statusCode,404)
})
