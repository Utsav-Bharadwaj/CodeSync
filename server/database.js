import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'

async function schema(client,file) {
    await client.query(`CREATE TABLE IF NOT EXISTS rooms(
      code text PRIMARY KEY, text text NOT NULL, language text NOT NULL,
      version integer NOT NULL CHECK(version>0))`)
    await client.query(`
      CREATE TABLE IF NOT EXISTS migrations(name text PRIMARY KEY)`)
    await client.query('CREATE TABLE IF NOT EXISTS accounts(id serial PRIMARY KEY,name text NOT NULL,email text UNIQUE NOT NULL,salt text NOT NULL,verifier text NOT NULL)')
    await client.query('CREATE TABLE IF NOT EXISTS sessions(digest text PRIMARY KEY,account_id integer REFERENCES accounts(id) ON DELETE CASCADE,expires timestamptz NOT NULL)')
    await client.query('ALTER TABLE rooms ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES accounts(id), ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now()')
    await client.query('CREATE INDEX IF NOT EXISTS room_history ON rooms(owner_id,updated_at DESC)')
    await client.query('ALTER TABLE rooms ADD COLUMN IF NOT EXISTS ystate bytea')
    await client.query('CREATE TABLE IF NOT EXISTS editors(code text REFERENCES rooms(code) ON DELETE CASCADE, account_id integer REFERENCES accounts(id) ON DELETE CASCADE, PRIMARY KEY(code,account_id))')
    await client.query(`CREATE TABLE IF NOT EXISTS access_requests(
      id serial PRIMARY KEY, code text NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      account_id integer NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      declined boolean NOT NULL DEFAULT false, UNIQUE(code,account_id))`)
    await client.query(`CREATE TABLE IF NOT EXISTS messages(
      id serial PRIMARY KEY, code text NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      author integer NOT NULL REFERENCES accounts(id), body text NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
      sent_at timestamptz NOT NULL DEFAULT now())`)
    await client.query('CREATE INDEX IF NOT EXISTS chat_history ON messages(code,id DESC)')
    if(file && existsSync(file) && (await client.query(
      "INSERT INTO migrations VALUES ('sqlite-v1') ON CONFLICT DO NOTHING RETURNING name"
    )).rows.length) {
      const old = new DatabaseSync(file,{readOnly:true})
      try {
        const rows = old.prepare('SELECT code,text,language,version FROM rooms').all()
        for(const row of rows){
          const {code,text,language,version}=row
          await client.query('INSERT INTO rooms(code,text,language,version) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[code,text,language,version])
          const check=await client.query('SELECT 1 FROM rooms WHERE code=$1 AND text=$2 AND language=$3 AND version=$4',[code,text,language,version])
          if(!check.rows.length) throw Error('Room conflict during import. Rolled back.')
        }
        console.log('Verified SQLite rooms:', rows.length)
      } finally { old.close() }
    }
}

export async function connect(directory,file,url) {
  if(!url) {
    const {PGlite} = await import('@electric-sql/pglite')
    const db = new PGlite(directory)
    await db.transaction(tx=>schema(tx,file))
    return {query:db.query.bind(db),end:()=>db.close(),mode:'PGlite'}
  }
  const {Pool}=await import('pg')
  const pool=new Pool({connectionString:url,connectionTimeoutMillis:5000})
  const client=await pool.connect()
  try {
    await client.query('BEGIN')
    await schema(client,file)
    await client.query('COMMIT')
  } catch(error) {
    await client.query('ROLLBACK')
    throw error
  } finally { client.release() }
  pool.mode='PostgreSQL'
  return pool
}
