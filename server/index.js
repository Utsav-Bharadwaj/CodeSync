import {production} from './config.js'
import {attach} from './live.js'
import {createApp} from './app.js'
import {connect} from './database.js'
import {join} from 'node:path'
if(production && !process.env.DATABASE_URL) throw Error('Production requires DATABASE_URL')
const db=await connect(join(import.meta.dirname,'.pglite'),production?null:join(import.meta.dirname,'rooms.sqlite'),process.env.DATABASE_URL)
const {app}=createApp(db)
const port=production?Number(process.env.PORT||10000):5173
const server=app.listen(port,production?'0.0.0.0':'127.0.0.1',()=>console.log(db.mode,'listening on',port))
const io=attach(server,app,db)
for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>io.close(()=>db.end()))
