(async function(){
  let cases=0,report,opened=0;
  const assert=(value,message)=>{if(!value)throw new Error(message)};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const host=document.createElement('div');host.innerHTML='<div class="string-item"><span class="origin_string">첫 번째 원문</span><div class="editContainer"><textarea placeholder="请输入译文">첫 번째 번역</textarea></div><textarea class="n-input__textarea-el">메모</textarea></div><div class="string-item"><span class="origin_string">두 번째 원문</span><div class="editContainer"><textarea placeholder="请输入译文">두 번째 번역</textarea></div></div>';
  document.body.appendChild(host);
  const source=host.querySelectorAll('.origin_string')[1];
  source.addEventListener('contextmenu',event=>{
    assert(event.view===document.defaultView,'native Window in contextmenu event');
    opened++;
    const menu=document.createElement('div');menu.innerHTML='<div data-dropdown-option><span class="n-dropdown-option-body_label">添加术语表</span></div>';
    menu.querySelector('[data-dropdown-option]').onclick=()=>{
      menu.remove();const modal=document.createElement('div');modal.className='n-modal-container';modal.innerHTML='<input class="n-input__input-el"><input class="n-input__input-el"><input class="n-input__input-el">';document.body.appendChild(modal);
    };document.body.appendChild(menu);
  });
  const select=()=>{const range=document.createRange();range.selectNodeContents(source);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);};
  const key=(key,mods={})=>source.dispatchEvent(new KeyboardEvent('keydown',{key,code:'Backquote',altKey:true,bubbles:true,cancelable:true,...mods}));
  try {
    for(const value of ['`','Dead']){
      select();key(value);
      const end=Date.now()+1500;while(!document.querySelector('.n-modal-container input')?.value&&Date.now()<end)await sleep(20);
      const inputs=document.querySelectorAll('.n-modal-container input');
      assert(inputs.length===3&&inputs[0].value==='용어','popup autofill');
      assert(inputs[1].value==='두 번째 원문'&&inputs[2].value==='두 번째 번역','same-row mapping skips note textarea');
      document.querySelector('.n-modal-container').remove();cases++;
    }
    assert(opened===2,'one popup per press, no duplicate document handler');
    window.getSelection().removeAllRanges();key('`');await sleep(20);assert(opened===2,'no selection does not open');cases++;
    select();key('`',{altKey:false,ctrlKey:true});await sleep(20);assert(opened===2,'Ctrl is not aliased');cases++;
    report={ok:true,cases};
  }catch(error){report={ok:false,cases,error:error.stack};}
  const out=document.createElement('pre');out.id='test-result';out.textContent=JSON.stringify(report);document.body.appendChild(out);
})();
