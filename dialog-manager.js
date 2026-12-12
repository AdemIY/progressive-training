'use strict';
// One modal at a time. The background is inert via showModal and additionally scroll-locked.
let activeManagedDialog=null;
let previousBodyStyles=null;
let previousScrollPosition=0;
let previousFocus=null;
function openManagedDialog(dialog){
  if(activeManagedDialog?.open){if(activeManagedDialog===dialog)return;throw Error('Bitte zuerst den offenen Dialog schließen.');}
  if(activeManagedDialog)releaseManagedDialog(activeManagedDialog);
  previousScrollPosition=window.scrollY;
  previousFocus=document.activeElement;
  const body=document.body;
  previousBodyStyles={position:body.style.position,top:body.style.top,width:body.style.width,overflow:body.style.overflow};
  dialog.showModal();
  activeManagedDialog=dialog;
  Object.assign(body.style,{position:'fixed',top:'-'+previousScrollPosition+'px',width:'100%',overflow:'hidden'});
  document.documentElement.classList.add('modal-scroll-lock');
  body.classList.add('dialog-open');
  dialog.addEventListener('close',()=>releaseManagedDialog(dialog),{once:true});
}
function releaseManagedDialog(dialog){
  if(activeManagedDialog!==dialog||dialog.open)return;
  Object.assign(document.body.style,previousBodyStyles);
  document.documentElement.classList.remove('modal-scroll-lock');
  document.body.classList.remove('dialog-open');
  activeManagedDialog=null;
  if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
  window.scrollTo({top:previousScrollPosition,left:0,behavior:'instant'});
}
