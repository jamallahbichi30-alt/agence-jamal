/* Immo-Gest — « Biens de ce propriétaire » dans la fiche client.
   Un bien garde un seul propriétaire, mais un client peut être propriétaire de plusieurs biens.
   Jusqu'ici la fiche client ne les montrait pas : on ne voyait le client que depuis chaque bien.
   Ce script ajoute, dans la fiche client, la liste de TOUS ses biens (clic = ouvre le bien). */
(function(){
  var TX={fr:['Biens de ce propriétaire','Aucun prix'],en:['Properties owned by this client','No price'],ar:['عقارات هذا المالك','بدون سعر']};
  function lang(){var l='fr';try{l=localStorage.getItem('agence_lang')||'fr'}catch(e){}return TX[l]?l:'fr'}
  function esc(v){return String(v==null?'':v).replace(/[&<>"]/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]})}

  function panel(clientId){
    var list=(D.biens||[]).filter(function(b){return b.proprio===clientId});
    if(!list.length)return null;
    var t=TX[lang()];
    var box=document.createElement('div');box.className='owner-biens';
    var h=document.createElement('div');h.className='owner-biens-title';
    h.textContent=t[0]+' ('+list.length+')';box.appendChild(h);
    list.forEach(function(b){
      var btn=document.createElement('button');btn.type='button';btn.className='owner-bien';
      var meta=[b.type,b.ville,b.prix?Number(b.prix).toLocaleString('fr-FR')+' MAD':'',b.statut].filter(Boolean).join(' • ');
      btn.innerHTML='<b>'+esc(b.titre||'—')+'</b><span>'+esc(meta)+'</span>';
      btn.addEventListener('click',function(){
        document.querySelector('#dlg').close();
        tab='biens';render();edit(b.id);
      });
      box.appendChild(btn);
    });
    return box;
  }

  function install(){
    if(typeof edit!=='function'||edit.__owner)return;
    var orig=edit;
    var wrapped=function(id){
      var out=orig.apply(this,arguments);
      try{
        if(tab==='clients'&&id){
          var frm=document.querySelector('#frm'),box=panel(id);
          if(frm&&box){
            var old=frm.querySelector('.owner-biens');if(old)old.remove();
            /* avant le titre « Fichiers » (le label juste au-dessus de la liste #fl) */
            var fl=frm.querySelector('#fl'),anchor=fl&&fl.previousElementSibling;
            if(anchor&&anchor.tagName==='LABEL')anchor.parentNode.insertBefore(box,anchor);
            else if(fl)fl.parentNode.insertBefore(box,fl);
            else frm.appendChild(box);
          }
        }
      }catch(e){}
      return out;
    };
    wrapped.__owner=true;
    edit=wrapped;
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
