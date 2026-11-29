/* Immo-Gest — zone de dépôt de fichiers (glisser-déposer + clic), en français / anglais / arabe.
   - Glissez des photos, vidéos ou documents sur la zone, ou cliquez dessus pour les choisir.
   - Le vrai champ de fichier reste en place (invisible) : l'application l'utilise comme avant,
     donc l'envoi, la limite de 25 Mo et la liste des fichiers ne changent pas. */
(function(){
  var T={
    fr:{title:'Glissez vos fichiers ici',or:'ou',btn:'Choisir des fichiers',hint:'Photos, vidéos (25 Mo max), PDF, Word, Excel',over:'Déposez pour envoyer',bad:'Type de fichier non accepté',
        busy:function(n){return 'Envoi de '+n+(n>1?' fichiers…':' fichier…')},done:function(n){return n+(n>1?' fichiers ajoutés':' fichier ajouté')}},
    en:{title:'Drag your files here',or:'or',btn:'Choose files',hint:'Photos, videos (25 MB max), PDF, Word, Excel',over:'Drop to upload',bad:'File type not accepted',
        busy:function(n){return 'Uploading '+n+(n>1?' files…':' file…')},done:function(n){return n+(n>1?' files added':' file added')}},
    ar:{title:'اسحب ملفاتك إلى هنا',or:'أو',btn:'اختيار ملفات',hint:'صور، فيديو (25 ميغابايت كحد أقصى)، PDF، Word، Excel',over:'أفلت الملفات للرفع',bad:'نوع الملف غير مقبول',
        busy:function(n){return 'جارٍ رفع '+n+' ملف…'},done:function(n){return 'تمت إضافة '+n+' ملف'}}
  };
  function lang(){var l='fr';try{l=localStorage.getItem('agence_lang')||'fr'}catch(e){}return T[l]?l:'fr'}
  var uid=0,ICON='<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V5"/><path d="m7 9.5 5-5 5 5"/><path d="M5 15v3.2A1.8 1.8 0 0 0 6.8 20h10.4a1.8 1.8 0 0 0 1.8-1.8V15"/></svg>';

  function el(tag,cls,txt){var e=document.createElement(tag);e.className=cls;if(txt!=null)e.textContent=txt;return e}

  /* Garde seulement les fichiers acceptés par le champ (images, vidéos, PDF, Word, Excel) */
  function accepted(inp,files){
    var acc=(inp.accept||'').split(',').map(function(x){return x.trim().toLowerCase()}).filter(Boolean);
    if(!acc.length)return files;
    return files.filter(function(f){
      var n=(f.name||'').toLowerCase(),t=(f.type||'').toLowerCase();
      return acc.some(function(a){
        if(a.charAt(0)==='.')return n.slice(-a.length)===a;
        if(a.slice(-2)==='/*')return t.indexOf(a.slice(0,-1))===0;
        return t===a;
      });
    });
  }
  function say(s,txt,ms){s.textContent=txt;if(ms)setTimeout(function(){if(s.textContent===txt)s.textContent=''},ms)}

  function enhance(inp){
    if(inp.dataset.pick||inp.hidden||inp.type!=='file')return;
    inp.dataset.pick='1';
    if(!inp.id)inp.id='fpick'+(++uid);
    var t=T[lang()];
    var lab=el('label','file-pick');lab.htmlFor=inp.id;
    var ic=el('span','file-pick-icon');ic.innerHTML=ICON;
    var ti=el('span','file-pick-title',t.title);
    var or=el('span','file-pick-or',t.or);
    var bt=el('span','file-pick-btn',t.btn);
    var hi=el('span','file-pick-hint',t.hint);
    var st=el('span','file-pick-status');st.setAttribute('role','status');st.setAttribute('aria-live','polite');
    [ic,ti,or,bt,hi,st].forEach(function(n){lab.appendChild(n)});
    inp.classList.add('file-native');
    inp.insertAdjacentElement('afterend',lab);

    var depth=0;
    function over(on){lab.classList.toggle('is-over',on);ti.textContent=on?t.over:t.title}
    lab.addEventListener('dragenter',function(e){e.preventDefault();depth++;over(true)});
    lab.addEventListener('dragover',function(e){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy'});
    lab.addEventListener('dragleave',function(){depth=Math.max(0,depth-1);if(!depth)over(false)});
    lab.addEventListener('drop',function(e){
      e.preventDefault();depth=0;over(false);
      var all=Array.prototype.slice.call((e.dataTransfer&&e.dataTransfer.files)||[]);
      var ok=accepted(inp,all);
      if(!ok.length){if(all.length)say(st,t.bad,4000);return}
      try{
        var dt=new DataTransfer();ok.forEach(function(f){dt.items.add(f)});
        inp.files=dt.files;
        inp.dispatchEvent(new Event('change',{bubbles:true}));  /* l'application prend le relais */
      }catch(err){say(st,t.bad,4000)}
    });
  }

  /* Suivi de l'envoi : lu en phase de capture, avant que l'application ne vide le champ */
  document.addEventListener('change',function(ev){
    var inp=ev.target;
    if(!inp||!inp.dataset||!inp.dataset.pick)return;
    var lab=inp.nextElementSibling,s=lab&&lab.querySelector('.file-pick-status');
    if(!s)return;
    var t=T[lang()],n=inp.files?inp.files.length:0;
    if(!n){s.textContent='';return}
    s.textContent=t.busy(n);
    var tries=0,iv=setInterval(function(){
      tries++;
      if(!inp.files||!inp.files.length||tries>200){
        clearInterval(iv);
        say(s,t.done(n),3500);
      }
    },300);
  },true);

  /* Empêche le navigateur d'ouvrir un fichier lâché à côté de la zone (et de quitter l'application) */
  function isFiles(e){var d=e.dataTransfer;return d&&d.types&&Array.prototype.indexOf.call(d.types,'Files')>-1}
  window.addEventListener('dragover',function(e){if(isFiles(e))e.preventDefault()});
  window.addEventListener('drop',function(e){if(isFiles(e))e.preventDefault()});

  function scan(){document.querySelectorAll('input[type=file]').forEach(enhance)}
  function start(){scan();new MutationObserver(scan).observe(document.body,{childList:true,subtree:true})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
