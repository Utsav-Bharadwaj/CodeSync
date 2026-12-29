export function installAccess(app,db){
  app.get('/api/access',async(req,res)=>{
    const {rows}=await db.query(`SELECT q.id,q.code,a.name,a.email FROM access_requests q
      JOIN rooms r USING(code) JOIN accounts a ON a.id=q.account_id
      WHERE r.owner_id=$1 AND NOT q.declined ORDER BY q.id`,[req.user.id])
    res.json(rows)
  })

  app.get('/api/access/:room',async(req,res)=>{
    const {rows}=await db.query(`SELECT CASE
      WHEN r.owner_id=$2 OR e.account_id IS NOT NULL THEN 'allowed'
      WHEN q.declined THEN 'declined' WHEN q.id IS NOT NULL THEN 'pending'
      ELSE 'private' END AS status FROM rooms r
      LEFT JOIN editors e ON e.code=r.code AND e.account_id=$2
      LEFT JOIN access_requests q ON q.code=r.code AND q.account_id=$2
      WHERE r.code=$1 AND r.owner_id IS NOT NULL`,[req.params.room,req.user.id])
    res.json(rows[0]||{status:'missing'})
  })

  app.post('/api/access',async(req,res)=>{
    const code=req.body?.code
    if(typeof code!=='string'||!/^[a-f0-9]{16}$/.test(code)) return res.status(400).json({error:'Invalid ID.'})
    const {rows}=await db.query(`INSERT INTO access_requests(code,account_id)
      SELECT code,$2 FROM rooms WHERE code=$1 AND owner_id<>$2
      AND NOT EXISTS(SELECT 1 FROM editors WHERE code=$1 AND account_id=$2)
      ON CONFLICT DO NOTHING RETURNING id`,[code,req.user.id])
    if(!rows.length)return res.status(409).json({error:'Room or request status changed. Check again.'})
    res.status(201).json({status:'pending'})
  })

  app.post('/api/access/decision',async(req,res)=>{
    const {id,approve}=req.body||{}
    if(!Number.isSafeInteger(id)||typeof approve!=='boolean')return res.status(400).json({error:'Invalid decision.'})
    const owned=`q.id=$1 AND NOT q.declined AND EXISTS
      (SELECT 1 FROM rooms r WHERE r.code=q.code AND r.owner_id=$2)`
    // Consume the pending request and grant membership in one atomic statement.
    const {rows}=await db.query(approve?
      `WITH accepted AS (DELETE FROM access_requests q WHERE ${owned} RETURNING code,account_id)
       INSERT INTO editors SELECT code,account_id FROM accepted ON CONFLICT DO NOTHING RETURNING code`:
      `UPDATE access_requests q SET declined=true WHERE ${owned} RETURNING code`,[id,req.user.id])
    if(!rows.length)return res.status(404).json({error:'Request unavailable.'})
    res.json({ok:true})
  })
}
