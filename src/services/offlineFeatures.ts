import {StorageService} from '../storage/asyncStorageService';

export type ReminderKind='hydration'|'stretch'|'eyeRest'|'sleep';
export type ProofStatus='pending'|'approved'|'rejected';
const keys={auth:'@komore:auth',reminders:'@komore:reminders',blocks:'@komore:blocks',proofs:'@komore:proofs',calendar:'@komore:calendar',sessions:'@komore:focus_sessions'};

export const OfflineFeatures={
 async register(name:string,email:string,password:string){
  if(!name.trim()||!email.includes('@')||password.length<6)throw new Error('Enter a valid name, email and 6-character password');
  const user={name:name.trim(),email:email.trim().toLowerCase()};
  await StorageService.setItem(keys.auth,{account:{user,password},sessionUser:user});return user;
 },
 async login(email:string,password:string){
  const state=await StorageService.getItem<any>(keys.auth);
  if(!state?.account||state.account.user.email!==email.trim().toLowerCase()||state.account.password!==password)throw new Error('Invalid offline credentials');
  await StorageService.setItem(keys.auth,{...state,sessionUser:state.account.user});return state.account.user;
 },
 async logout(){const state=await StorageService.getItem<any>(keys.auth);if(!state?.account)return true;return StorageService.setItem(keys.auth,{account:state.account,sessionUser:null});},
 getAuth:()=>StorageService.getItem<any>(keys.auth),
 async reminders(){return (await StorageService.getItem<any[]>(keys.reminders))||[{kind:'hydration',enabled:true,intervalMinutes:60},{kind:'stretch',enabled:true,intervalMinutes:50},{kind:'eyeRest',enabled:true,intervalMinutes:20},{kind:'sleep',enabled:true,intervalMinutes:0}];},
 async saveReminder(kind:ReminderKind,enabled:boolean,intervalMinutes:number){const all=await this.reminders();const next=[...all.filter(x=>x.kind!==kind),{kind,enabled,intervalMinutes}];await StorageService.setItem(keys.reminders,next);return next;},
 async resetDemo(){await Promise.all(Object.values(keys).map(key=>StorageService.removeItem(key)));},
 async blocks(){return (await StorageService.getItem<any>(keys.blocks))||{apps:['Instagram','TikTok','YouTube'],websites:['instagram.com','reddit.com'],enabled:false};},
 async saveBlocks(value:any){await StorageService.setItem(keys.blocks,value);},
 async addWebsite(domain:string){const current=await this.blocks();let normalized=domain.trim().toLowerCase().replace('https://','').replace('http://','');if(normalized.startsWith('www.'))normalized=normalized.slice(4);normalized=normalized.split('/')[0];if(!normalized||!normalized.includes('.'))throw new Error('Enter a valid domain such as example.com');const websites=Array.from(new Set([...(current.websites||[]),normalized]));const next={...current,websites};await this.saveBlocks(next);return next;},
 async removeWebsite(domain:string){const current=await this.blocks();const next={...current,websites:(current.websites||[]).filter((x:string)=>x!==domain)};await this.saveBlocks(next);return next;},
 async setAppBlocked(app:string,blocked:boolean){const current=await this.blocks();const apps=blocked?Array.from(new Set([...(current.apps||[]),app])):(current.apps||[]).filter((x:string)=>x!==app);const next={...current,apps};await this.saveBlocks(next);return next;},
 async proofs(){return (await StorageService.getItem<any[]>(keys.proofs))||[];},
 async addProof(task:string,note:string){if(!task.trim()||!note.trim())throw new Error('Add a task and a short proof note first');const all=await this.proofs();const item={id:Date.now().toString(),task:task.trim(),note:note.trim(),status:'pending' as ProofStatus,createdAt:new Date().toISOString()};await StorageService.setItem(keys.proofs,[item,...all]);return item;},
 async setProofStatus(id:string,status:ProofStatus){const all=await this.proofs();const next=all.map(item=>item.id===id?{...item,status}:item);await StorageService.setItem(keys.proofs,next);return next;},
 async sessions(){return (await StorageService.getItem<any[]>(keys.sessions))||[];},
 async addSession(task:string,minutes:number){const all=await this.sessions();const item={id:Date.now().toString(),task,minutes,completedAt:new Date().toISOString()};await StorageService.setItem(keys.sessions,[item,...all]);return item;},
 async calendar(){return (await StorageService.getItem<any[]>(keys.calendar))||[];},
 async mockSync(){const events=[{id:'demo-1',title:'Study block',date:new Date().toISOString(),source:'Offline demo'}];await StorageService.setItem(keys.calendar,events);return events;},
};
