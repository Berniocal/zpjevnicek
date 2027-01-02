/* One-shot voice search: browser recognition is opt-in; no recordings or transcripts stored here. */
(()=>{
  'use strict';
  const selector='#q,#addQuery,#edit-search,#editSearch,#sbManageSearch';
  const key='zpj-voice-search-consent-v1';
  const style=document.createElement('style');style.textContent=`
    .zpj-voice-wrap{position:relative;display:block;min-width:0;width:100%}
    .zpj-voice-wrap>input{width:100%;min-width:0;box-sizing:border-box;padding-right:48px!important}
    .zpj-voice-wrap.search-field>input{padding-right:86px!important}
    .zpj-voice-wrap.search-field>button:not(.zpj-voice-mic){right:44px}
    .zpj-voice-wrap>button.zpj-voice-mic{position:absolute;inset:0 2px 0 auto;width:42px;padding:0;border:0;border-radius:10px;background:transparent;color:inherit;display:grid;place-items:center;touch-action:manipulation;cursor:pointer}
    .zpj-voice-mic svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
    .zpj-voice-wrap>button.zpj-voice-mic:hover,.zpj-voice-wrap>button.zpj-voice-mic:focus-visible{background:rgba(127,149,187,.18)}
    .zpj-voice-wrap>button.zpj-voice-mic[aria-pressed=true]{color:white;background:#ad2338;animation:zpj-voice-pulse 1s infinite alternate}
    @keyframes zpj-voice-pulse{to{opacity:.65}}
    @media(prefers-reduced-motion:reduce){.zpj-voice-wrap>button.zpj-voice-mic{animation:none!important}}
    .zpj-voice-wrap>.zpj-voice-status{position:absolute;top:calc(100% + 4px);right:0;z-index:20;max-width:100%;background:var(--card,#18243a);color:var(--ink,#fff);border:1px solid currentColor;border-radius:9px;padding:7px 10px;font-size:.85rem;box-shadow:0 3px 12px #0004}
    .zpj-voice-status[hidden]{display:none!important}
  `;document.head.append(style);
  const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12.5" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3.5M9 21.5h6"/></svg>';
  let session=null;
  function label(button,active){const value=active?'Ukončit diktování':'Diktovat hledaný výraz';button.title=value;button.setAttribute('aria-label',value);button.setAttribute('aria-pressed',String(active));}
  function tell(wrap,message,keep=false){const status=wrap.querySelector('.zpj-voice-status');clearTimeout(status.timer);status.textContent=message;status.hidden=!message;if(message&&!keep)status.timer=setTimeout(()=>{status.hidden=true},3800);}
  function finish(s){if(session!==s)return false;session=null;clearTimeout(s.timer);label(s.button,false);return true;}
  function cancel(){if(!session)return;let s=session;finish(s);try{s.rec.abort()}catch{}tell(s.wrap,'');}
  function stop(s){if(session!==s||s.stopping)return;s.stopping=true;clearTimeout(s.timer);s.timer=setTimeout(()=>{if(finish(s)){try{s.rec.abort()}catch{}tell(s.wrap,'Diktování skončilo. Zkus to znovu.')}},4500);try{s.rec.stop()}catch{}}
  function permitted(){try{if(localStorage.getItem(key)==='1')return true}catch{}if(!confirm('Povolit hlasové vyhledávání? Prohlížeč může posílat hlas své rozpoznávací službě. Zpěvníček zvuk neukládá.'))return false;try{localStorage.setItem(key,'1')}catch{}return true;}
  function start(input,button,wrap){
    if(session?.input===input){stop(session);return}cancel();
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Recognition){tell(wrap,'Tento prohlížeč diktování nepodporuje. Použij mikrofon klávesnice.');return}
    if(!permitted())return;
    let rec;try{rec=new Recognition()}catch{tell(wrap,'Mikrofon se nepodařilo spustit.');return}
    rec.lang='cs-CZ';rec.continuous=false;rec.interimResults=true;rec.maxAlternatives=1;
    const s={input,button,wrap,rec,final:'',timer:0,stopping:false,writing:false};session=s;label(button,true);tell(wrap,'Čekám na mikrofon…',true);
    rec.onstart=()=>{if(session===s)tell(wrap,'Poslouchám…',true)};
    rec.onresult=e=>{
      if(session!==s)return;
      if(!input.isConnected||!input.getClientRects().length){cancel();return}
      // Each result event contains the current recognition hypothesis. Replace it,
      // rather than appending revisions of the same words. Trigger normal search now.
      let final='',interim='';
      for(let i=0;i<e.results.length;i++){const result=e.results[i];if(result.isFinal)final+=' '+result[0].transcript;else interim+=' '+result[0].transcript}
      s.final=final.trim();
      const spoken=(final+interim).trim();
      if(spoken&&spoken!==input.value){s.writing=true;try{input.value=spoken;input.dispatchEvent(new Event('input',{bubbles:true}))}finally{s.writing=false}}
      if(session===s)tell(wrap,'Poslouchám…',true);
    };
    rec.onspeechend=()=>stop(s);
    rec.onerror=e=>{if(finish(s))tell(wrap,['not-allowed','service-not-allowed'].includes(e.error)?'Povol mikrofon v nastavení webu.':'Diktování se nezdařilo. Zkus to znovu.')};
    rec.onend=()=>{if(!finish(s))return;tell(wrap,'')};
    try{s.timer=setTimeout(()=>stop(s),20000);rec.start()}catch{finish(s);tell(wrap,'Mikrofon se nepodařilo spustit.')}
  }
  function decorate(){
    document.querySelectorAll(selector).forEach(input=>{
      if(input.disabled||input.readOnly||input.closest('.zpj-voice-wrap'))return;
      let wrap=input.parentElement;if(!wrap.classList.contains('search-field')){const node=document.createElement('span');input.before(node);node.append(input);wrap=node}wrap.classList.add('zpj-voice-wrap');
      const button=document.createElement('button');button.type='button';button.className='zpj-voice-mic';button.innerHTML=icon;label(button,false);
      const status=document.createElement('span');status.className='zpj-voice-status';status.hidden=true;status.setAttribute('role','status');status.setAttribute('aria-live','polite');
      button.addEventListener('pointerdown',e=>e.preventDefault());button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();start(input,button,wrap)});
      input.addEventListener('input',()=>{if(session?.input===input&&!session.writing)cancel()});wrap.append(button,status);
      input.closest('dialog')?.addEventListener('close',()=>{if(session?.input===input)cancel()});
    });
    if(session&&(!session.input.isConnected||!session.input.getClientRects().length))cancel();
  }
  decorate();
  let queued=false;new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;decorate()})}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','open','style']});
  window.addEventListener('pagehide',cancel);window.addEventListener('hashchange',cancel);window.addEventListener('popstate',cancel);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()});document.addEventListener('toggle',()=>{if(session&&!session.input.getClientRects().length)cancel()},true);
})();
