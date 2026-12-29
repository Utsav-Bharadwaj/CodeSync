import {build} from 'esbuild'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
mkdirSync('generated',{recursive:true})
const read=path=>readFileSync('node_modules/'+path,'utf8')
const cpp=await build({entryPoints:['JSCPP'],bundle:true,globalName:'Cpp',format:'iife',write:false,plugins:[{
  name:'stdio',setup(b){
    b.onResolve({filter:/^(stream|util)$/},({path})=>({path,namespace:'shim'}))
    b.onLoad({filter:/.*/,namespace:'shim'},()=>({contents:'exports.Stream=class {};exports.inspect=String'}))
  }
}]})
writeFileSync('generated/cpp.txt',cpp.outputFiles[0].text)
writeFileSync('generated/python.txt',read('skulpt/dist/skulpt.min.js')+'\n'+read('skulpt/dist/skulpt-stdlib.js'))
writeFileSync('generated/java.txt',read('java2js/java2js_worker.js'))
