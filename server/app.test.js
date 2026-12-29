import {connect} from './database.js'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createApp} from './app.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import http from 'node:http'

test('room lifecycle, validation, stale writes and restart',async t=>{
  const dir=mkdtempSync(tmpdir()+'/codesync-')
  const file=dir+'/test.sqlite'
  const source=new DatabaseSync(file)
  source.exec("CREATE TABLE rooms(code TEXT PRIMARY KEY,text TEXT,language TEXT,version INTEGER); INSERT INTO rooms VALUES('1234567890abcdef','hello','python',7)")
  source.close()
  let db=await connect(dir+'/pg',file)
  const {app}=createApp(db)
  const server=app.listen(0,'127.0.0.1')
  await new Promise(resolve=>server.once('listening',resolve))
  t.after(async()=>{server.close();await db.end();rmSync(dir,{recursive:true})})
  let cookie=""
  function send(method,path='',body) {
    return new Promise((resolve,reject)=>{
      const req=http.request({host:'127.0.0.1',port:server.address().port,method,path:'/api/'+(path.startsWith('@')?path.slice(1):'rooms'+path),
        headers:{cookie,host:'127.0.0.1:5173','content-type':'application/json'}},async res=>{
          if(res.headers['set-cookie']) cookie=res.headers['set-cookie'][0].split(';')[0]
          let raw=''
          for await(const part of res) raw+=part
          resolve({status:res.statusCode,data:JSON.parse(raw)})
        })
      req.on('error',reject)
      req.end(JSON.stringify(body))
    })
  }
  const person={name:'Test',email:'first@example.test',password:'test-only-12345678'}
  assert.equal((await send('POST')).status,401)
  assert.equal((await send('POST','@register',person)).status,200)
  assert.equal((await send('POST','@register',person)).status,409)
  assert.equal((await send('GET','@me')).data.name,'Test')
  const created=await send('POST')
  assert.equal(created.status,201)
  const path='/'+created.data.code
  const edit={language:'java',text:'class Demo {}',version:1}
  assert.equal((await send('PUT',path,edit)).status,200)
  assert.equal((await send('PUT',path,edit)).status,409)
  assert.equal((await send('PUT',path,{...edit,language:'invalid'})).status,400)
  assert.equal((await send('GET','/bad')).status,400)
  assert.equal((await send('GET','/0000000000000000')).status,404)
  const saved=(await send('GET',path)).data
  assert.deepEqual(saved,{...created.data,...edit,version:2})
  const legacy={code:'1234567890abcdef'}
  assert.equal((await send('POST','@import',legacy)).data.version,7)
  assert.equal((await send('GET')).data.length,2)
  const old=cookie
  await send('POST','@logout',{})
  cookie=old
  assert.equal((await send('GET',path)).status,401)
  assert.equal((await send('POST','@login',{...person,password:'invalid-password'})).status,401)
  assert.equal((await send('POST','@login',person)).status,200)
  assert.equal((await send('GET',path)).data.text,edit.text)
  const owner=cookie
  cookie=""
  await send('POST','@register',{...person,email:'second@example.test'})
  assert.equal((await send('GET')).data.length,0)
  assert.equal((await send('GET',path)).status,404)
  assert.equal((await send('PUT',path,{...edit,version:2})).status,404)
  assert.equal((await send('POST','@import',legacy)).status,404)
  const guest=cookie
  const status=async()=> (await send('GET','@access'+path)).data.status
  assert.equal(await status(),'private')
  for(const code of [saved.code,legacy.code]){
    assert.equal((await send('POST','@access',{code})).status,201)
    assert.equal((await send('POST','@access',{code})).status,409)
  }
  assert.equal(await status(),'pending')
  assert.equal((await send('GET',path)).status,404)
  assert.deepEqual((await send('GET','@access')).data,[])
  cookie=owner
  const [first,second]=(await send('GET','@access')).data
  const decide=(id,approve)=>send('POST','@access/decision',{id,approve})
  cookie=guest
  assert.equal((await decide(first.id,true)).status,404)
  cookie=owner
  assert.equal((await decide(first.id,true)).status,200)
  assert.equal((await decide(second.id,false)).status,200)
  assert.equal((await decide(second.id,true)).status,404)
  cookie=guest
  assert.equal(await status(),'allowed')
  assert.equal((await send('GET',path)).data.text,edit.text)
  assert.equal((await send('GET','@access/'+legacy.code)).data.status,'declined')
  assert.equal((await send('GET','/'+legacy.code)).status,404)
  await db.query("UPDATE sessions SET expires=now()-interval '1 day'")
  assert.equal((await send('GET')).status,401)
  await db.end()
  db=await connect(dir+'/pg',file)
  assert.deepEqual((await db.query('SELECT code,text,language,version FROM rooms WHERE code=$1',[saved.code])).rows[0],saved)
})
