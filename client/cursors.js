import * as Y from 'yjs'

export const colors=['#71e5bd','#ffb982','#94baff','#f5a8d1','#c6b0ff','#f1da77']
export function bindCursors(view,shared,socket,peers){
  const model=view.getModel()
  const markers=new Map()
  let timer
  function publish(){
    if(timer)return
    timer=setTimeout(()=>{
      timer=null; if(!socket.connected||!view.hasTextFocus())return
      const offset=model.getOffsetAt(view.getPosition())
      if(offset<=shared.length)socket.volatile.emit('cursor',{item:Y.createRelativePositionFromTypeIndex(shared,offset).item})
    },45)
  }
  function draw(){
    for(const [key,p] of markers){
      if(!p.position)continue
      const absolute=Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(p.position),shared.doc)
      if(!absolute||absolute.type!==shared)continue
      p.at=model.getPositionAt(absolute.index)
      view.layoutContentWidget(p.widget)
    }
  }
  function roster(list){
    for(const [key,p] of markers)if(!list.some(peer=>peer.key===key)){
      view.removeContentWidget(p.widget)
      markers.delete(key)
    }
    for(const peer of list){
      if(peer.key===socket.id||markers.has(peer.key))continue
      const node=document.createElement('div')
      node.className='remoteCaret'
      node.style.color=colors[peer.id%colors.length]
      const label=document.createElement('span')
      label.textContent=peer.name
      node.append(label)
      const marker={position:peer.position}
      marker.widget={getId:()=>peer.key,getDomNode:()=>node,
        getPosition:()=>marker.at?{position:marker.at,preference:[0]}:null}
      markers.set(peer.key,marker)
      view.addContentWidget(marker.widget)
    }
    draw()
    publish()
  }
  function move(key,pos){
    const marker=markers.get(key)
    if(marker){marker.position=pos;draw()}
  }
  const focus=view.onDidFocusEditorText(publish)
  const change=view.onDidChangeCursorPosition(publish)
  roster(peers)
  socket.on('presence',roster)
  socket.on('cursor',move)
  const reset=()=>roster([])
  socket.on('disconnect',reset)
  shared.doc.on('afterTransaction',draw)
  return ()=>{
    reset()
    clearTimeout(timer)
    focus.dispose()
    change.dispose()
    shared.doc.off('afterTransaction',draw)
    socket.off('presence',roster)
    socket.off('cursor',move)
    socket.off('disconnect',reset)
  }
}
