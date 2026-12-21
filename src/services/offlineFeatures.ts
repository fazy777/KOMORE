import {StorageService} from '../storage/asyncStorageService';
export type ReminderKind='hydration'|'stretch'|'eyeRest'|'sleep';
export type ProofStatus='pending'|'approved'|'rejected';
const keys={auth:'@komore:auth',reminders:'@komore:reminders',blocks:'@komore:blocks',proofs:'@komore:proofs',calendar:'@komore:calendar',sessions:'@komore:focus_sessions'};
export const OfflineFeatures={
 async register(name:string,email:string,password:string){if(!name||!email.includes('@')||password.length<6) throw new Error('Enter a valid name, email and 6-character password'); const user={name,email}; await StorageService.setItem(keys.auth,{user}); return user;},
 async login(email:string,password:string){const state=await StorageService.getItem<any>(keys.auth); if(!state||state.user.email!==email||password.length<6) throw new Error('Invalid offline credentials'); return state.user;},
 logout(){return StorageService.removeItem(keys.auth);},
 getAuth:()=>StorageService.getItem<any>(keys.auth),
 async reminders(){return (await StorageService.getItem<any[]>(keys.reminders))||[];},
 async saveReminder(kind:ReminderKind,enabled:boolean,intervalMinutes:number){const all=await this.reminders(); const next=[...all.filter(x=>x.kind!==kind),{kind,enabled,intervalMinutes}]; await StorageService.setItem(keys.reminders,next); return next;},
 async blocks(){return (await StorageService.getItem<any>(keys.blocks))||{apps:['Instagram','TikTok','YouTube'],websites:['instagram.com','reddit.com'],enabled:false};},
 async saveBlocks(value:any){await StorageService.setItem(keys.blocks,value);},
 async proofs(){return (await StorageService.getItem<any[]>(keys.proofs))||[];},
 async addProof(task:string,note:string){const all=await this.proofs(); const item={id:Date.now().toString(),task,note,status:'pending' as ProofStatus,createdAt:new Date().toISOString()}; await StorageService.setItem(keys.proofs,[item,...all]); return item;},
 async sessions(){return (await StorageService.getItem<any[]>(keys.sessions))||[];},
 async addSession(task:string,minutes:number){const all=await this.sessions(); const item={id:Date.now().toString(),task,minutes,completedAt:new Date().toISOString()}; await StorageService.setItem(keys.sessions,[item,...all]); return item;},
 async calendar(){return (await StorageService.getItem<any[]>(keys.calendar))||[];},
 async mockSync(){const events=[{id:'demo-1',title:'Study block',date:new Date().toISOString(),source:'Offline demo'}]; await StorageService.setItem(keys.calendar,events); return events;},
};
