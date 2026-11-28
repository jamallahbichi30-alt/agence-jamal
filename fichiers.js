/* Immo-Gest — sélecteur de fichiers traduit (français / anglais / arabe)
   Le texte « Choose Files / No file chosen » dépend du navigateur et ne peut pas être
   traduit par le CSS. Ce petit script le remplace par un bouton dans la langue de l'application.
   Le vrai champ de fichier reste en place (invisible) : le reste du code n'est pas modifié. */
(function(){
  var T={
    fr:{btn:'Choisir des fichiers',none:'Aucun fichier choisi',busy:function(n){return 'Envoi de '+n+(n>1?' fichiers…':' fichier…')},done:function(n){return n+(n>1?' fichiers ajoutés':' fichier ajouté')}},
    en:{btn:'Choose files',none:'No file chosen',busy:function(n){return 'Uploading '+n+(n>1?' files…':' file…')},done:function(n){return n+(n>1?' files added':' file added')}},
    ar:{btn:'اختيار ملفات',none:'لم يتم اختيار أي ملف',busy:function(n){return 'جارٍ رفع '+n+' ملف…'},done:function(n){return 'تمت إضافة '+n+' ملف'}}
  };
  function lang(){var l='fr';try{l=localStorage.getItem('agence_lang')||'fr'}catch(e){}return T[l]?l:'fr'}
  var uid=0;
  function enhance(inp){
    if(inp.dataset.pick||inp.hidden||inp.type!=='file')return;
    inp.dataset.pick='1';
    if(!inp.id)inp.id='fpick'+(++uid);
    var t=T[lang()];
    var lab=document.createElement('label');
    lab.className='file-pick';lab.htmlFor=inp.id;
    var b=document.createElement('span');b.className='file-pick-btn';b.textContent=t.btn;
    var s=document.createElement('span');s.className='file-pick-status';s.textContent=t.none;
    lab.appendChild(b);lab.appendChild(s);
    inp.classList.add('file-native');
    inp.insertAdjacentElement('afterend',lab);
  }
  function scan(root){(root.querySelectorAll?root:document).querySelectorAll('input[type=file]').forEach(enhance)}
  document.addEventListener('change',function(ev){
    var inp=ev.target;
    if(!inp||!inp.dataset||!inp.dataset.pick)return;
    var lab=inp.nextElementSibling,s=lab&&lab.querySelector('.file-pick-status');
    if(!s)return;
    var t=T[lang()],n=inp.files?inp.files.length:0;
    if(!n){s.textContent=t.none;return}
    s.textContent=t.busy(n);
    var tries=0,iv=setInterval(function(){
      tries++;
      if(!inp.files||!inp.files.length||tries>200){
        clearInterval(iv);
        s.textContent=t.done(n);
        setTimeout(function(){s.textContent=t.none},3500);
      }
    },300);
  },true);
  function start(){
    scan(document);
    new MutationObserver(function(){scan(document)}).observe(document.body,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
