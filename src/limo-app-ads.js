/* Limo Chat — live promotional carousel for the primary Apps tab. */
(function () {
  'use strict';
  const state={rows:[],index:0,timer:0,poll:0,channel:null,loading:false,request:0,installed:false};
  const getRoot=()=>document.getElementById('limo-apps-ad-carousel');
  const getClient=()=>window.LimoCore?.supabase;
  function stopRotation(){if(state.timer)window.clearTimeout(state.timer);state.timer=0;}
  function scheduleRotation(){
    stopRotation();
    if(document.visibilityState==='hidden'||state.rows.length<2)return;
    const current=state.rows[state.index]||state.rows[0];
    const seconds=Math.max(3,Math.min(30,Number(current?.display_seconds)||6));
    state.timer=window.setTimeout(()=>{state.index=(state.index+1)%state.rows.length;paint();},seconds*1000);
  }
  function safeTarget(value){
    if(!value)return '';
    try{const url=new URL(value,window.location.href);return ['https:','http:'].includes(url.protocol)?url.href:'';}
    catch{return '';}
  }
  function paint(){
    const root=getRoot();if(!root)return;
    root.replaceChildren();
    if(!state.rows.length){root.hidden=true;stopRotation();return;}
    state.index=Math.min(state.index,state.rows.length-1);
    root.dataset.orientation=state.rows[state.index]?.orientation==='portrait'?'portrait':'landscape';
    root.hidden=false;
    const track=document.createElement('div');track.className='limo-apps-ad-track';
    const dots=document.createElement('div');dots.className='limo-apps-ad-dots';dots.hidden=state.rows.length<2;
    state.rows.forEach((ad,index)=>{
      const target=safeTarget(ad.target_url);
      const slide=document.createElement(target?'a':'div');
      slide.className='limo-apps-ad-slide'+(index===state.index?' is-active':'');
      if(target){slide.href=target;slide.target='_blank';slide.rel='noopener noreferrer';slide.setAttribute('aria-label',ad.title||'بازکردن تبلیغ');}
      const image=document.createElement('img');
      image.src=getClient().storage.from('limo-app-ads').getPublicUrl(ad.image_path).data.publicUrl;
      image.alt=ad.title||'تبلیغات ویژه لیمو چت';image.loading=index===state.index?'eager':'lazy';image.decoding='async';
      image.onerror=()=>{slide.hidden=true;if([...track.children].every(item=>item.hidden))root.hidden=true;};
      slide.append(image);track.append(slide);
      if(state.rows.length>1){
        const dot=document.createElement('button');dot.type='button';
        dot.className='limo-apps-ad-dot'+(index===state.index?' is-active':'');
        dot.setAttribute('aria-label','نمایش تبلیغ '+(index+1));
        dot.addEventListener('click',()=>{state.index=index;paint();});dots.append(dot);
      }
    });
    root.append(track,dots);scheduleRotation();
  }
  async function loadAds(){
    const client=getClient();if(!client||state.loading)return;
    const request=++state.request;state.loading=true;
    try{
      const now=new Date().toISOString();
      const {data,error}=await client.from('limo_app_ads')
        .select('id,title,image_path,target_url,starts_at,ends_at,display_seconds,sort_order,orientation,created_at')
        .eq('is_active',true).lte('starts_at',now).gt('ends_at',now)
        .order('sort_order',{ascending:true}).order('created_at',{ascending:false}).limit(12);
      if(request!==state.request)return;
      if(error)throw error;
      state.rows=(data||[]).filter(ad=>typeof ad.image_path==='string'&&ad.image_path.length>0);
      state.index=0;paint();
    }catch(error){console.warn('Limo Apps advertisements could not be loaded:',error?.message||error);state.rows=[];paint();}
    finally{if(request===state.request)state.loading=false;}
  }
  function startLiveUpdates(){
    const client=getClient();if(!client)return;
    void loadAds();
    if(!state.channel){
      state.channel=client.channel('limo-primary-apps-ads-live')
        .on('postgres_changes',{event:'*',schema:'public',table:'limo_app_ads'},()=>{void loadAds();}).subscribe();
    }
    if(!state.poll)state.poll=window.setInterval(()=>{if(document.visibilityState!=='hidden')void loadAds();},45000);
  }
  function install(){
    if(state.installed||typeof window.switchTab!=='function')return;
    state.installed=true;const originalSwitchTab=window.switchTab;
    window.switchTab=function(name){
      const result=originalSwitchTab.apply(this,arguments);
      if(name==='apps')startLiveUpdates();else stopRotation();
      return result;
    };
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='hidden')stopRotation();
      else if(document.getElementById('screen-apps')?.classList.contains('active')){
        scheduleRotation();if(!state.rows.length)void loadAds();
      }
    });
    if(document.getElementById('screen-apps')?.classList.contains('active'))startLiveUpdates();
  }
  window.addEventListener('limo:boot-ready',install,{once:true});
  if(window.__limoBootReady)install();
  window.LimoAppsAds={refresh:loadAds};
})();
