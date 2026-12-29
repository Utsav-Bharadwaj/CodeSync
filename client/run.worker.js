import {execute} from './execute.js'
const runtimes={
  python:()=>import('./generated/python.txt?raw'),
  cpp:()=>import('./generated/cpp.txt?raw'),
  java:()=>import('./generated/java.txt?raw')
}
self.onmessage=async({data})=>{
  try{
    const load=runtimes[data.language==='c'?'cpp':data.language]
    const result=await execute(data,load?(await load()).default:'')
    self.postMessage(result)
  }catch(e){self.postMessage({error:e.message||'Unable to load language runtime.'})}
}
