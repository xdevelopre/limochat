(()=>{'use strict';
const W='limo_offline_workspace_v1',Q='limo_offline_outbox_v1',DB='limo_offline_secure_v1';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d}catch{return d}},write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let dbPromise;
function openDb(){if(!('indexedDB'in window))return Promise.reject(Error('IndexedDB unavailable'));if(dbPromise)return dbPromise;dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('records'))req.result.createObjectStore('records',{keyPath:'key'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});return dbPromise;}
async function getRecord(key){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('records','readonly'),req=tx.objectStore('records').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});}
async function putRecord(record){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('records','readwrite');tx.objectStore('records').put(record);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);});}
async function deviceKey(){let row=await getRecord('device-key');if(row?.value)return row.value;const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);await putRecord({key:'device-key',value:key});return key;}
async function securePut(key,value){try{const k=await deviceKey(),iv=crypto.getRandomValues(new Uint8Array(12)),plain=new TextEncoder().encode(JSON.stringify(value)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,plain);await putRecord({key,iv:Array.from(iv),value:Array.from(new Uint8Array(cipher)),updatedAt:Date.now()});return true;}catch(error){console.warn('Encrypted offline cache unavailable:',error);return false;}}
async function secureGet(key){try{const row=await getRecord(key);if(!row?.value||!row.iv)return null;const k=await deviceKey(),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(row.iv)},k,new Uint8Array(row.value));return JSON.parse(new TextDecoder().decode(plain));}catch{return null;}}
window.LimoOffline={
 getWorkspace(){return read(W,{notes:'',drafts:'',contacts:[]})},
 saveWorkspace(v){write(W,{notes:String(v.notes||''),drafts:String(v.drafts||''),contacts:Array.isArray(v.contacts)?v.contacts:[]})},
 enqueue(item){if(!item?.ownerId||!item?.payload?.client_message_id)throw Error('invalid queue item');const q=read(Q,[]);if(q.some(x=>x.payload.client_message_id===item.payload.client_message_id))return q.length;q.push({ownerId:String(item.ownerId),table:item.table==='global_messages'?'global_messages':'messages',payload:item.payload,createdAt:new Date().toISOString()});write(Q,q.slice(-300));return q.length},
 pending(owner){return read(Q,[]).filter(x=>x.ownerId===String(owner))},
 async flush(owner,sender){if(!navigator.onLine||typeof sender!=='function')return{sent:0,remaining:this.pending(owner).length};const all=read(Q,[]),mine=all.filter(x=>x.ownerId===String(owner)),other=all.filter(x=>x.ownerId!==String(owner));let sent=0,failed=[];for(let i=0;i<mine.length;i++){try{await sender(mine[i]);sent++;}catch{failed=mine.slice(i);break;}}write(Q,[...other,...failed]);return{sent,remaining:failed.length};},
 clearQueue(owner){write(Q,read(Q,[]).filter(x=>x.ownerId!==String(owner)))},
 cacheProfile(owner,profile){return securePut('profile:'+owner,profile)},
 getCachedProfile(owner){return secureGet('profile:'+owner)},
 cacheChatList(owner,rows){return securePut('chats:'+owner,rows)},
 getCachedChatList(owner){return secureGet('chats:'+owner)},
 cacheMessages(owner,chatKey,payload){return securePut('messages:'+owner+':'+chatKey,payload)},
 getCachedMessages(owner,chatKey){return secureGet('messages:'+owner+':'+chatKey)}
};
const wake=()=>{if(navigator.onLine)window.dispatchEvent(new CustomEvent('limo:online'));};
window.addEventListener('online',wake);window.addEventListener('focus',wake);window.addEventListener('pageshow',wake);document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();});
})();