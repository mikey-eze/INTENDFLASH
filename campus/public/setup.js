'use strict';
const el=id=>document.getElementById(id);
el('generate').onclick=async()=>{
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  const key=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace('=','');
  const id=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  el('private').value=key;
  el('public').value='IF-'+Array.from(new Uint8Array(id),b=>b.toString(16).padStart(2,'0')).join('');
  el('generate').hidden=true;el('details').hidden=false;
};
async function copy(id){
  try{await navigator.clipboard.writeText(el(id).value);el('notice').textContent=id==='public'?'Public ID copied.':'Private key copied. Store it in your password manager.'}
  catch{el(id).select();el('notice').textContent='Use the copy shortcut on your keyboard.'}
}
el('copyId').onclick=()=>copy('public');
el('saveKey').onclick=()=>copy('private');
window.addEventListener('pagehide',()=>{el('private').value='';el('public').value='';el('generate').hidden=false;el('details').hidden=true});
