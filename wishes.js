(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const config=window.CHRISTMAS_WISHES_CONFIG||{};
  const base=String(config.supabaseUrl||'').trim().replace(/\/+$/,'');
  const key=String(config.publishableKey||'').trim();
  const empty=!base&&!key;
  let valid=false;
  try {
    const url=new URL(base);
    const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    valid=(url.protocol==='https:'||local&&url.protocol==='http:')&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/'&&key.startsWith('sb_publishable_')&&key.length>20;
  } catch(_) {}
  const mode=empty?'demo':valid?'shared':'invalid';
  const dialog=$('wishes-dialog'), storageKey='ascii-christmas-demo-wishes-v1';
  const tabs=[$('tab-wall'),$('tab-write')];
  let submitting=false,refreshing=false,poll=null,lastPosted=0;
  if(mode==='shared') {
    $('wish-mode').textContent='共享祝福墙 · 留言公开可见 · 打开面板时每 15 秒更新';
    $('wish-privacy').textContent='发布后，所有打开这个链接的人都能看到你的昵称和祝福。请勿填写手机号、住址等私人信息。';
  } else if(mode==='invalid') {
    $('wish-mode').textContent='共享配置不完整，请检查 wishes-config.js 中的网址和 Publishable key';
    $('post-wish').disabled=true;
    $('refresh-wishes').disabled=true;
  }
  function status(text,error=false){$('wish-status').textContent=text;$('wish-status').dataset.error=String(error);}
  function tab(index,focus=false){
    tabs.forEach((button,i)=>{button.setAttribute('aria-selected',String(i===index));button.tabIndex=i===index?0:-1;});
    $('panel-wall').hidden=index!==0;$('panel-write').hidden=index!==1;
    if(focus)tabs[index].focus();
  }
  tabs.forEach((button,i)=>{
    button.addEventListener('click',()=>tab(i));
    button.addEventListener('keydown',event=>{
      if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
        event.preventDefault();tab(event.key==='Home'?0:event.key==='End'?1:1-i,true);
      }
    });
  });
  $('start-wish').addEventListener('click',()=>{tab(1);$('wish-message').focus();});
  function readDemo(){
    try{const rows=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(rows)?rows.filter(r=>r&&typeof r.message==='string').slice(0,50):[];}
    catch(_){return [];}
  }
  function render(rows){
    const list=$('wish-list');list.replaceChildren();
    const items=Array.isArray(rows)?rows.filter(r=>r&&typeof r.nickname==='string'&&typeof r.message==='string').slice(0,50):[];
    $('wish-count').textContent=items.length?`最近 ${items.length} 条祝福`:'最新祝福';
    $('start-wish').textContent=items.length?'我也想留一句祝福':'挂上你的第一句祝福';
    if(!items.length){
      const item=document.createElement('li');item.className='wish-empty';
      const star=document.createElement('span');star.textContent='*';item.append(star,document.createTextNode('第一盏灯，留给你来点亮。'));list.append(item);return;
    }
    for(const row of items){
      const item=document.createElement('li');item.className='wish-card';
      const head=document.createElement('div');head.className='wish-card-top';
      const name=document.createElement('strong');name.textContent=row.nickname.slice(0,20)||'一位路过的朋友';
      const when=document.createElement('time'),date=new Date(row.created_at);
      if(!Number.isNaN(date.getTime())){when.dateTime=date.toISOString();when.textContent=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(date);}
      const message=document.createElement('p');message.textContent=row.message.slice(0,120);
      head.append(name,when);item.append(head,message);list.append(item);
    }
  }
  async function request(method,body){
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
    const endpoint=new URL(base+'/rest/v1/christmas_wishes');
    if(method==='GET'){
      endpoint.searchParams.set('select','id,nickname,message,created_at');endpoint.searchParams.set('order','created_at.desc');endpoint.searchParams.set('limit','50');
    }
    try{
      const response=await fetch(endpoint,{
        method,signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{apikey:key,'Content-Type':'application/json',...(method==='POST'?{Prefer:'return=minimal'}:{})},
        ...(body?{body:JSON.stringify(body)}:{})
      });
      if(!response.ok){const error=new Error('request_failed');error.status=response.status;throw error;}
      return method==='GET'?await response.json():null;
    }finally{clearTimeout(timeout);}
  }
  async function refresh({silent=false}={}){
    if(refreshing||mode==='invalid')return false;
    refreshing=true;$('refresh-wishes').disabled=true;
    if(!silent)status('正在收集树上的祝福……');
    try{
      const rows=mode==='demo'?readDemo():await request('GET');
      render(rows);
      if(!silent)status(mode==='demo'?'本机演示：这些祝福只保存在当前浏览器。':'已更新，愿你也收获一份温暖。');
      return true;
    }catch(_){
      status('暂时没能读取祝福，点击“刷新”再试。',true);return false;
    }finally{refreshing=false;$('refresh-wishes').disabled=false;}
  }
  function stopPolling(){clearInterval(poll);poll=null;}
  function startPolling(){
    stopPolling();if(mode==='shared')poll=setInterval(()=>{if(dialog.open&&!document.hidden&&!submitting)refresh({silent:true});},15000);
  }
  $('open-wishes').addEventListener('click',()=>{
    tab(0);dialog.showModal();
    if(mode==='invalid')status('请按部署教程完成共享配置。',true);
    else refresh();
    startPolling();
  });
  $('close-wishes').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',stopPolling);
  dialog.addEventListener('click',event=>{
    if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}
  });
  $('refresh-wishes').addEventListener('click',()=>refresh());
  addEventListener('storage',event=>{if(event.key===storageKey&&mode==='demo'&&dialog.open)refresh({silent:true});});
  $('wish-message').addEventListener('input',()=>{
    $('wish-message').setCustomValidity('');$('wish-length').textContent=`${$('wish-message').value.length} / 120`;
  });
  $('public-wish-form').addEventListener('submit',async event=>{
    event.preventDefault();if(submitting||mode==='invalid')return;
    const nickname=$('wish-nickname').value.trim()||'一位路过的朋友';
    const message=$('wish-message').value.trim();
    if(!message||message.length>120||nickname.length>20){$('wish-message').setCustomValidity('请写下 1～120 字的祝福，昵称最多 20 字。');$('wish-message').reportValidity();return;}
    if(Date.now()-lastPosted<10000){status('上一句祝福已经送达，稍等一会儿再写吧。');return;}
    const button=$('post-wish');submitting=true;button.disabled=true;button.textContent='正在挂上祝福……';status('正在送出你的心意……');
    try{
      if(mode==='shared')await request('POST',{nickname,message});
      else{
        const rows=readDemo();rows.unshift({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),nickname,message,created_at:new Date().toISOString()});
        localStorage.setItem(storageKey,JSON.stringify(rows.slice(0,50)));
      }
      lastPosted=Date.now();$('wish-message').value='';$('wish-length').textContent='0 / 120';tab(0);
      const loaded=await refresh({silent:true});
      status(mode==='demo'?'已加入本机祝福墙。接入共享数据库后，其他人才能看到。':loaded?'祝福已挂上树，大家都能看到了。':'祝福已提交成功，列表暂未更新，请稍后点“刷新”。');
      document.dispatchEvent(new CustomEvent('christmas-wish-posted'));
    }catch(error){
      if(error.name==='AbortError'||error instanceof TypeError)status('网络连接中断，结果暂不能确认。请先刷新祝福墙检查，再决定是否重试。',true);
      else status(error.status===401||error.status===403?'发布未成功，请检查公开密钥和数据库的读写权限。':'发布未成功，文字还在，请稍后再试。',true);
    }finally{submitting=false;button.disabled=false;button.textContent='挂上我的祝福';}
  });
})();
