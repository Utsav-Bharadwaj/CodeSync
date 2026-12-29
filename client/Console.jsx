import React,{useRef,useState,useEffect} from 'react'
import Runner from './run.worker.js?worker'

const hints={
  python:'Python subset · input() reads one line.',
  javascript:'Synchronous JavaScript · readline() reads one line. No Node or DOM.',
  c:'C subset · use stdio.h with scanf and printf.',
  cpp:'C++ subset · use iostream with cin and cout. Limited STL.',
  java:'Java subset · use a main method, Scanner and System.out.println. Results may differ from a JVM.'
}
export default function Console({language,read}){
  const [stdin,setStdin]=useState('')
  const [result,setResult]=useState({})
  const [running,setRunning]=useState(false)
  const job=useRef()
  function cancel(){
    clearTimeout(job.current?.timer)
    job.current?.worker.terminate()
    job.current=null
  }
  useEffect(()=>cancel,[])
  function run(){
    const source=read()
    if(!source.trim())return setResult({error:'Type some code in the editor first.'})
    if(source.length>100000||stdin.length>32000)return setResult({error:'Maximum 100,000 code characters and 32,000 input characters.'})
    const worker=new Runner()
    const started=performance.now()
    function finish(data){
      if(job.current?.worker!==worker)return
      cancel()
      setRunning(false)
      setResult({...data,language,ms:Math.round(performance.now()-started)})
    }
    job.current={worker,timer:setTimeout(()=>finish({error:'Worker timed out.'}),10000)}
    setRunning(true)
    setResult({})
    worker.onmessage=e=>finish(e.data)
    worker.onerror=e=>finish({error:e.message||'Runtime failed to start.'})
    worker.postMessage({language,source,stdin})
  }
  return <div className="runner">
    <div className="controls">
      {running?<button className="stop" onClick={()=>{cancel();setRunning(false);setResult({error:'Stopped'})}}>■ Stop</button>:
        <button onClick={run}>▶ Run</button>}
      <span>{running?'Running…':result.ms!==undefined?result.language+' · '+result.ms+' ms':'Local run · 5 s limit'}</span>
      <button className="clear" disabled={running} onClick={()=>setResult({})}>Clear output</button>
    </div>
    <div className="io">
      <label>Custom input<textarea placeholder="One line per input" value={stdin} onChange={e=>setStdin(e.target.value)} spellCheck={false}/></label>
      <div>Output<pre role="log" aria-label="Program output">{result.output}{result.error?<span className="failure">{result.error.slice(0,3000)}</span>:result.ms!==undefined&&!result.output?'Finished without output.':null}</pre></div>
    </div>
    <div className="hint">{hints[language]} Input and results stay in this tab.</div>
  </div>
}
