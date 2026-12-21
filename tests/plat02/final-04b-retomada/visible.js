async function visible(){
 const os=window.OesteSombrio, $=id=>document.getElementById(id)
 const own=os.authSession.userId
 const prefix=['oeste.rascunho',own,'c3333333-3333-4333-8333-333333333333','d4444444-4444-4444-8444-444444444444',''].join('.')
 const drafts=Object.keys(localStorage).filter(k=>k.startsWith(prefix))
 if(drafts.length!==1)throw Error('owner')
 const raw=localStorage[drafts[0]]
 $('home-screen').style.display='none'
 $('mesa-screen').style.display='flex'
 document.body.classList.add('mesa-fullscreen-active')
 os.switchMesaSidebarTab('fichas')
 await new Promise(done=>setTimeout(done,500))
 const panel=$('mesa-sidebar-feed')
 const result={width:panel.getBoundingClientRect().width,css:panel.style.getPropertyValue('--mesa-sheet-panel-width'),
   visible:$('mesa-sidebar-resizer').getClientRects().length>0,author:own==='a1111111-1111-4111-8111-111111111111',
   draft:drafts[0].split('.').at(-1)}
 document.body.classList.remove('mesa-fullscreen-active')
 $('mesa-screen').style.display='none'
 $('ficha').style.display='block'
 os.applyState(JSON.parse(raw).state,{readOnlyMode:true})
 result.name=$('nome').value==='QA em revisão'&&$('nome').getClientRects().length>0
 result.notes=$('notas').value==='rascunho da criação'
 if(localStorage[drafts[0]]!==raw)throw Error('changed')
 return result
}
