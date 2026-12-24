import {StorageService} from '../src/storage/asyncStorageService';
import {OfflineFeatures} from '../src/services/offlineFeatures';

describe('offline demo features',()=>{
 beforeEach(async()=>{await StorageService.clearAll();});
 it('registers, logs out without deleting account, and logs back in',async()=>{
  const user=await OfflineFeatures.register('A Student','A@Example.com','secret1'); expect(user.email).toBe('a@example.com');
  expect((await OfflineFeatures.getAuth())?.sessionUser).toEqual(user);
  await OfflineFeatures.logout(); expect((await OfflineFeatures.getAuth())?.sessionUser).toBeNull();
  expect(await OfflineFeatures.login('a@example.com','secret1')).toEqual(user);
 });
 it('rejects invalid local registration and credentials',async()=>{
  await expect(OfflineFeatures.register('','x','short')).rejects.toThrow();
  await expect(OfflineFeatures.login('x@y.com','secret1')).rejects.toThrow('Invalid offline credentials');
 });
 it('saves and updates reminder choices',async()=>{
  const updated=await OfflineFeatures.saveReminder('hydration',false,30);
  expect(updated.find(r=>r.kind==='hydration')).toMatchObject({enabled:false,intervalMinutes:30});
 });
 it('persists blocking configuration and normalizes website rules',async()=>{
  await OfflineFeatures.saveBlocks({enabled:true,apps:['TikTok'],websites:[]});
  await OfflineFeatures.addWebsite('https://www.Example.com/path');
  expect(await OfflineFeatures.blocks()).toEqual({enabled:true,apps:['TikTok'],websites:['example.com']});
  await expect(OfflineFeatures.addWebsite('not-a-domain')).rejects.toThrow('Enter a valid domain');
 });
 it('stores proof notes and focus history',async()=>{
  const proof=await OfflineFeatures.addProof('Math','Solved page 2');
  expect(proof).toMatchObject({task:'Math',note:'Solved page 2',status:'pending'});
  await OfflineFeatures.addSession('Math',25);
  expect(await OfflineFeatures.sessions()).toHaveLength(1);
 });
 it('provides an offline calendar sync result and can reset demo data',async()=>{
  expect((await OfflineFeatures.mockSync())[0].source).toBe('Offline demo');
  await OfflineFeatures.resetDemo(); expect(await OfflineFeatures.calendar()).toEqual([]);
 });
});
