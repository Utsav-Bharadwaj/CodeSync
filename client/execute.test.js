import {execute} from './execute.js'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
const cases={
  python:'n=int(input())\nprint(n+1)',
  javascript:'console.log(Number(readline())+1)',
  java:'import java.util.Scanner; public class Main { public static void main(String[] args) { Scanner sc=new Scanner(System.in); int x=sc.nextInt(); System.out.println(x+1); }}',
  c:'#include <stdio.h>\nint main(){int n;scanf("%d",&n);printf("%d",n+1);return 0;}',
  cpp:'#include <iostream>\nusing namespace std;\nint main(){int n;cin>>n;cout<<n+1;return 0;}'
}
for(const [language,source] of Object.entries(cases)){
  test(language,async()=>{
    const runtime=language==='javascript'?'':readFileSync('generated/'+(language==='c'?'cpp':language)+'.txt','utf8')
    const result=await execute({language,source,stdin:'41'},runtime)
    assert.equal(result.error,undefined)
    assert.equal(result.output.trim(),'42')
  })
}
test('Python diagnostic',async()=>{
 const result=await execute({language:'python',source:'print(1/0)',stdin:''},readFileSync('generated/python.txt','utf8'))
 assert.match(result.error,/ZeroDivisionError/)
})
test('guest cannot access Node or browser APIs',async()=>{
 const result=await execute({language:'javascript',source:'console.log(typeof process, typeof fetch, typeof document)',stdin:''})
 assert.equal(result.output.trim(),'undefined undefined undefined')
})
test('limit output',async()=>{
 const result=await execute({language:'javascript',source:'print("a".repeat(70000))',stdin:''})
 assert.equal(result.output.length,65536)
 assert.match(result.error,/truncated/)
})
test('interrupt infinite loop',async()=>{
 const result=await execute({language:'javascript',source:'while(true){}',stdin:''})
 assert.match(result.error,/Time limit/)
})
