import {bindCursors} from './cursors.js'
import React, {useEffect, useRef} from 'react'
import {editor} from 'monaco-editor/editor/editor.api.js'
import Worker from 'monaco-editor/editor/editor.worker.js?worker'
import 'monaco-editor/editor/browser/coreCommands.js'
import 'monaco-editor/editor/contrib/suggest/browser/suggestController.js'
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js'
import 'monaco-editor/editor/contrib/find/browser/findController.js'
import 'monaco-editor/editor/contrib/wordOperations/browser/wordOperations.js'
import 'monaco-editor/languages/definitions/cpp/register.js'
import 'monaco-editor/languages/definitions/java/register.js'
import 'monaco-editor/languages/definitions/javascript/register.js'
import 'monaco-editor/languages/definitions/python/register.js'

self.MonacoEnvironment = {getWorker: () => new Worker()}
editor.defineTheme('codesync', {
  base:'vs-dark', inherit:true, rules:[],
  colors:{'editor.background':'#101924','editor.lineHighlightBackground':'#182738',
    'editorCursor.foreground':'#69efc3','editorLineNumber.activeForeground':'#69efc3'}
})

export default function Editor({theme,initialText, language, shared, socket, peers, onEdit}) {
  useEffect(()=>{editor.setTheme(theme==='light'?'vs':'codesync')},[theme])
  const host = useRef(null)
  const instance = useRef(null)
  useEffect(() => {
    const view = editor.create(host.current, {
      value:initialText, language, theme:theme==='light'?'vs':'codesync', ariaLabel:'Code editor',
      automaticLayout:true, minimap:{enabled:false}, fontSize:16, lineHeight:25,
      padding:{top:16}, scrollBeyondLastLine:false, autoIndent:'full',
      wordBasedSuggestions:'currentDocument', bracketPairColorization:{enabled:true}
    })
    instance.current = view
    const model=view.getModel()
    model.setEOL(0)
    let remote=false
    const listener=view.onDidChangeModelContent(event=>{
      if(remote)return
      if(!shared)return onEdit(view.getValue())
      shared.doc.transact(()=>{
        for(const change of [...event.changes].sort((a,b)=>b.rangeOffset-a.rangeOffset)){
          if(change.rangeLength)shared.delete(change.rangeOffset,change.rangeLength)
          if(change.text)shared.insert(change.rangeOffset,change.text)
        }
      },view)
    })
    function receive(event,transaction){
      if(transaction.origin===view)return
      let offset=0
      const edits=[]
      for(const op of event.delta){
        if(op.retain){offset+=op.retain;continue}
        const start=model.getPositionAt(offset)
        offset+=op.delete||0
        const end=model.getPositionAt(offset)
        edits.push({range:{startLineNumber:start.lineNumber,startColumn:start.column,endLineNumber:end.lineNumber,endColumn:end.column},text:op.insert||''})
      }
      remote=true
      try{model.applyEdits(edits)}finally{remote=false}
    }
    shared?.observe(receive)
    const cleanup=socket && bindCursors(view,shared,socket,peers)
    return () => {
      cleanup?.()
      shared?.unobserve(receive)
      listener.dispose()
      view.dispose()
    }
  }, [])
  useEffect(() => {
    editor.setModelLanguage(instance.current.getModel(), language)
  }, [language])
  return <div ref={host} className="editor"/>
}
