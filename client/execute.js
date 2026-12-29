import {getQuickJS} from 'quickjs-emscripten'

const setup=String.raw`
var self=globalThis, window=globalThis, global=globalThis;
var console={log:(...v)=>write(v.join(" ")+"\n"),error:(...v)=>write(v.join(" ")+"\n"),warn:()=>{}};
var lines=stdin.replace(/\r\n/g,"\n").split("\n"), readline=()=>lines.shift()??null;
var prompt=readline, print=console.log, input=readline;
`
const scripts={
python:`
Sk.configure({__future__:Sk.python3,output:write,read:path=>{
 if (!Sk.builtinFiles.files[path]) throw Error("Unsupported module: "+path)
 return Sk.builtinFiles.files[path]
},inputfun:()=>{let s=readline();if(s===null)throw Error("Input exhausted");return s}});
try {Sk.importMainWithBody("<stdin>",false,source,false)} catch(e){throw Error(String(e))}
`,
cpp:`
var exitCode=Cpp.run(source,stdin,{stdio:{write:s=>write(String(s))}});
if(exitCode)throw Error("Exit code "+exitCode);
`,
java:String.raw`
var jdk={},translated;
var System={out:{print:v=>write(String(v)),println:(v="")=>write(String(v)+"\n")},in:stdin};
var Integer={parseInt:s=>parseInt(s,10)},Double={parseDouble:Number};
class Scanner{
 constructor(s){this.s=s}
 next(){const m=this.s.match(/^\s*(\S+)/);if(!m)throw Error('Input exhausted');this.s=this.s.slice(m[0].length);return m[1]}
 nextInt(){return parseInt(this.next(),10)}
 nextDouble(){return Number(this.next())}
 nextLine(){const i=this.s.indexOf("\n");const s=i<0?this.s:this.s.slice(0,i);this.s=i<0?"":this.s.slice(i+1);return s}
 close(){}
}
self.postMessage=s=>translated=s;
self.addEventListener=(name,fn)=>fn({data:source});
`}
export async function execute({language,source,stdin},runtime=''){
  const engine=await getQuickJS()
  const vm=engine.newContext()
  vm.runtime.setMemoryLimit(64*1024*1024)
  vm.runtime.setMaxStackSize(1024*1024)
  const end=Date.now()+5000
  vm.runtime.setInterruptHandler(()=>Date.now()>end)
  let output='',overflow=false
  function evaluate(code){
    const r=vm.evalCode(code,'program')
    if(r.error){
      const error=vm.dump(r.error)
      r.error.dispose()
      throw Error(error?.message||String(error))
    }
    r.value.dispose()
  }
  try{
    const writer=vm.newFunction('write',str=>{
      if(overflow)return
      const v=vm.getString(str)
      overflow=output.length+v.length>65536
      output+=v.slice(0,65536-output.length)
    })
    vm.setProp(vm.global,'write',writer)
    writer.dispose()
    for(const [key,value] of Object.entries({source,stdin})){
      const handle=vm.newString(value)
      vm.setProp(vm.global,key,handle)
      handle.dispose()
    }
    evaluate(setup)
    if(language==='javascript')evaluate(source)
    else if(language==='java'){
      evaluate(scripts.java)
      evaluate(runtime)
      evaluate(String.raw`eval(translated.replace(/await\s+(?=\w+\.next\w*\()/g,""));jdk.main([])`)
    }else{
      evaluate(runtime)
      evaluate(language==='python'?scripts.python:scripts.cpp)
    }
    if(overflow)throw Error('Output truncated at 65,536 characters.')
    return {output}
  }catch(e){return {output,error:Date.now()>=end?'Time limit exceeded':e.message}}
  finally{vm.dispose()}
}
