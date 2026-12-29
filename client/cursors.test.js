import {bindCursors} from './cursors.js'
import * as Y from 'yjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {EventEmitter,once} from 'node:events'

test('Monaco cursor sends the end marker and anchors within text',async()=>{
  const doc=new Y.Doc(),text=doc.getText('code')
  text.insert(0,'abc')
  const socket=new EventEmitter()
  socket.volatile=socket
  socket.connected=true
  let offset=3,change
  const stub={dispose(){}}
  const view={getModel:()=>({getOffsetAt:()=>offset}),getPosition:()=>({}),hasTextFocus:()=>true,
    onDidFocusEditorText:()=>stub,onDidChangeCursorPosition:fn=>{change=fn;return stub}}
  const clean=bindCursors(view,text,socket,[])
  assert.equal((await once(socket,'cursor'))[0].item,null)
  offset=1
  change()
  const [position]=await once(socket,'cursor')
  text.insert(0,'xy')
  const relative=Y.createRelativePositionFromJSON({...position,tname:'code',assoc:0})
  assert.equal(Y.createAbsolutePositionFromRelativePosition(relative,doc).index,3)
  clean()
  doc.destroy()
})
