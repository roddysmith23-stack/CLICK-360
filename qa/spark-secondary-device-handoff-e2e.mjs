// Native IndexedDB and localStorage, with synthetic read-only Firestore responses.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {_android, chromium, webkit} from 'playwright';

const requested=process.argv[2];
assert(!requested||['chromium','webkit','android'].includes(requested),'Use a local browser or the isolated Android emulator');
const android=requested==='android';
const files=['spark-modular-migration.js','spark-modular-recovery.js','v16-storage.js','spark-migration-bootstrap.js'];
const sources=await Promise.all(files.map(file=>readFile(file,'utf8')));
const supportSources=await Promise.all(['p0a-journal-reader.js','device-health-readonly.js','modular-operation-journal.js']
  .map(file=>readFile(file,'utf8')));
const baseline=execFileSync('git',['show','470456c28bb7d09d26c73cd331cbe9ca8971ec83:spark-migration-bootstrap.js'],{encoding:'utf8'});

for(const name of requested?[requested]:['chromium','webkit']){
  const device=android?(await _android.devices()).find(d=>d.serial()==='emulator-5554'):null;
  if(android)assert(device,'Isolated Android emulator not connected');
  const browser=android?null:await (name==='chromium'?chromium:webkit).launch();
  const origin='https://secondary-handoff.example.test';
  try{
    const context=android?await device.launchBrowser():await browser.newContext();
    try{
      await context.route(origin+'/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Secondary handoff</title>'}));
      const page=await context.newPage();
      await page.goto(origin);
      for(const content of [...sources.slice(0,-1),baseline])await page.addScriptTag({content});
      await page.evaluate(async()=>{
        const owner='synthetic-secondary-owner',business='synthetic-retail',b='aaaaaaaaaaaa',projectId='click-360';
        const identity={ownerUid:owner,ownerId:owner,businessId:owner,tenantKey:`owner:${owner}:business:${owner}`,schemaVersion:10};
        const tenant={...identity,authUid:owner};
        const data={businesses:[{id:business}],products:[{id:'confirmed-product',businessId:business}]};
        const snapshot={...data,identity};
        const api=CLICK360_SPARK_MIGRATION,remoteHash=await api.hash(data),sourceHash=await api.hash({...snapshot,sales:[]});
        const control={ownerUid:owner,schemaVersion:2,storageMode:'modular',phase:'MODULAR',semanticEquality:'PASS',
          recordVersion:5,remoteRevision:2,sourceHash,reconstructedHash:sourceHash,remoteHash,
          businessIds:[business],buildSha:'2875f6e7496f',sourceDeviceId:'original-apple'};
        window.CLICK360_FIREBASE_CONFIG={projectId};
        window.click360Auth={currentUser:{uid:owner}};
        window.CLICK360_RELEASE_ASSETS=Object.fromEntries(['app.js','firebase-service.js','v16-storage.js','modular-operation-journal.js',
          'spark-modular-migration.js','spark-modular-reconciliation.js','spark-modular-recovery.js','spark-modular-importer.js',
          'spark-modular-record-codec.js','spark-modular-handoff.js','spark-migration-bootstrap.js'].map(file=>[file,b]));
        const docs={
          [`businesses/${owner}/metadata/storage`]:control,
          [`businesses/${owner}/state/main`]:{revision:2,payload:{identity,data}},
          [`businesses/${owner}/storageApprovals/runtimePreparation`]:{captureHash:'f'.repeat(64)},
          'storageRollout/sparkV1':{enabled:true,operationalAccess:true,automaticCutover:true,pilotOwnerUids:[owner]},
          [`accountAccess/${owner}`]:{plan:'founder_legacy'}
        };
        const db={app:{options:{projectId}},doc:path=>({get:async({source})=>{
          if(source!=='server')throw Error('EXPECTED_SERVER_READ');
          return {data:()=>structuredClone(docs[path]),exists:Object.hasOwn(docs,path),metadata:{fromCache:false,hasPendingWrites:false}};
        }})};
        await CLICK360_V16_STORAGE.putSnapshot(tenant,snapshot,{source:'local_change',pendingRemoteSync:true,deviceRevision:'old-receipt'});
        const before=await CLICK360_V16_STORAGE.getSnapshot(tenant);
        localStorage.setItem('synthetic-legacy-cache',JSON.stringify(snapshot));
        window.FIXTURE={tenant,before,business,options:{db,ownerUid:owner,actorUid:owner,buildSha:b,projectId,
          resolveUser:()=>click360Auth.currentUser,resolveContext:()=>tenant,leaseHeld:()=>true,
          readLocal:()=>CLICK360_V16_STORAGE.getSnapshot(tenant),
          readSecondaryCache:options=>options?.allowUnconfirmedReceipt===true
            ?{primary:localStorage.getItem('synthetic-legacy-cache'),older:null,metadata:'synthetic unconfirmed receipt'}:null}};
        try{await CLICK360_SPARK_MIGRATION_BOOTSTRAP.create(FIXTURE.options).verifyLocalHandoff();}
        catch(error){if(error.message==='SPARK_LOCAL_HANDOFF_PIN_REQUIRED')return;throw error;}
        throw Error('BASELINE_BLOCK_NOT_REPRODUCED');
      });
      await page.addScriptTag({content:sources.at(-1)});
      for(const content of supportSources)await page.addScriptTag({content});
      await page.evaluate(async()=>{
        const {tenant,options,before}=FIXTURE;
        window.click360TenantContext=tenant;
        window.click360User={uid:tenant.authUid,ownerId:tenant.authUid,role:'owner'};
        window.click360IsMixedBuild=()=>false;
        window.click360StartupDiagnostic={phase:'FAILED',
          errorCode:'STARTUP_VERIFY_LOCAL_HANDOFF_SPARK_SECONDARY_LOCAL_REVIEW_REQUIRED'};
        const changeRecord=record=>new Promise((resolve,reject)=>{
          const open=indexedDB.open('CLICK360_V16_DB');
          open.onerror=()=>reject(open.error);
          open.onsuccess=()=>{
            const db=open.result,tx=db.transaction('tenantSnapshots','readwrite');
            tx.objectStore('tenantSnapshots').put(record);
            tx.oncomplete=()=>{db.close();resolve();};
            tx.onabort=()=>{db.close();reject(tx.error);};
          };
        });
        const historical={...before};
        delete historical.cloudCapacityBlocked;
        delete historical.pendingOperations;
        for(const [record,reviewCode,flags] of [
          [historical,'LOCAL_RECORD_UNVERIFIED',['CAPACITY_NOT_EXPLICITLY_FALSE','PENDING_REFERENCES_NOT_AN_ARRAY']],
          [{...before,cloudCapacityBlocked:true},'CAPACITY_PENDING',['CAPACITY_NOT_EXPLICITLY_FALSE']],
          [{...before,pendingOperations:['synthetic-pending-reference']},'LOCAL_OPERATIONS_PENDING',['PENDING_REFERENCES_PRESENT']],
          [{...before,cloudCapacityBlocked:'false',pendingOperations:null},'LOCAL_RECORD_UNVERIFIED',
            ['CAPACITY_NOT_EXPLICITLY_FALSE','PENDING_REFERENCES_NOT_AN_ARRAY']]
        ]){
          await changeRecord(record);
          try{
            await CLICK360_SPARK_MIGRATION_BOOTSTRAP.create(options).verifyLocalHandoff();
            throw Error('UNVERIFIED_FIXTURE_UNLOCKED');
          }catch(error){
            if(error.message!=='SPARK_SECONDARY_LOCAL_REVIEW_REQUIRED'||error.localReviewCode!==reviewCode)throw error;
          }
          const storageBefore=JSON.stringify(localStorage);
          const report=await CLICK360_DEVICE_READONLY_SUPPORT.inspectStartup({localReviewCode:reviewCode});
          if(report.reviewCode!==reviewCode||JSON.stringify(report.indexedDb.blockedPredicates)!==JSON.stringify(flags)
            ||report.indexedDb.types.pendingOperations!==(Object.hasOwn(record,'pendingOperations')
              ?record.pendingOperations===null?'null':'array':'absent')
            ||report.indexedDb.pendingReferenceCount!==(Array.isArray(record.pendingOperations)?record.pendingOperations.length:null)
            ||!report.journal.enumerationComplete||report.journal.recordCount!==0||report.remoteLedgerChecked)
            throw Error('STARTUP_REPORT_WRONG_CLASSIFICATION');
          const raw=JSON.stringify(report);
          if(raw.includes(tenant.authUid)||raw.includes('synthetic-pending-reference')||raw.includes('confirmed-product'))
            throw Error('STARTUP_REPORT_PRIVATE_DATA_LEAK');
          if(JSON.stringify(await options.readLocal())!==JSON.stringify(record)||JSON.stringify(localStorage)!==storageBefore)
            throw Error('DIAGNOSTIC_MUTATED_LOCAL_COPY');
        }
        if((await indexedDB.databases?.())?.some(db=>db.name==='click360-modular-outbox-v1'))
          throw Error('DIAGNOSTIC_CREATED_ABSENT_JOURNAL');
        window.checkHistoricalJournal=async()=>{
          const auth=click360Auth.currentUser;
          const verifiedJournal=await CLICK360_MODULAR_JOURNAL.open();
          verifiedJournal.close();
          const payload={kind:'sale',actorUid:tenant.authUid,privateNote:'synthetic-uncommitted-sale'};
          const payloadHash=await CLICK360_SPARK_MIGRATION.hash(payload);
          const scope={ownerUid:tenant.authUid,businessId:FIXTURE.business,actorUid:tenant.authUid,payload,payloadHash};
          await new Promise((resolve,reject)=>{
            const open=indexedDB.open('click360-modular-outbox-v1');
            open.onerror=()=>reject(open.error);
            open.onsuccess=()=>{
              const db=open.result,tx=db.transaction('operations','readwrite');
              for(const state of ['queued','unknown','confirmed']){
                tx.objectStore('operations').add({...scope,state,operationId:state,key:`${scope.ownerUid}:${scope.businessId}:${state}`});
              }
              tx.oncomplete=()=>{db.close();resolve();};
              tx.onabort=()=>{db.close();reject(tx.error);};
            };
          });
          const inspect=()=>CLICK360_DEVICE_READONLY_SUPPORT.inspectStartup({localReviewCode:'LOCAL_RECORD_UNVERIFIED'});
          const {journal}=await inspect();
          if(!journal.enumerationComplete||journal.recordCount!==3||journal.unknown!==1||journal.queued!==1
            ||journal.projectionPending!==1||journal.payloadHashErrors!==0||!journal.fingerprint
            ||JSON.stringify(journal).includes(payload.privateNote))
            throw Error('DIAGNOSTIC_MISSED_REAL_OWNER_JOURNAL_ROWS');
          const second=await inspect();
          if(second.journal.fingerprint!==journal.fingerprint)throw Error('DIAGNOSTIC_CHANGED_JOURNAL');
          click360Auth.currentUser={uid:'separate-account'};
          try{await inspect();throw Error('DIAGNOSTIC_CROSSED_OWNER');}
          catch(error){if(error.message!=='OWNER_SESSION_REQUIRED')throw error;}
          finally{click360Auth.currentUser=auth;}
        };
        await changeRecord(before);
      });
      await page.evaluate(async()=>{
        const {tenant,before,business,options}=FIXTURE,api=CLICK360_SPARK_MIGRATION;
        const proof=await CLICK360_SPARK_MIGRATION_BOOTSTRAP.create(options).verifyLocalHandoff();
        if(proof.status!=='SECONDARY_CACHE_PRESERVED')throw Error('VERIFY_SECONDARY_FAILED');
        const candidate={identity:before.snapshot.identity,businesses:[{id:business}],products:[]};
        await CLICK360_V16_STORAGE.promoteVerifiedSnapshot(tenant,candidate,
          {verifiedLocalHandoff:proof,source:'spark_operational_candidate',deviceRevision:'modular',expectedDeviceRevision:before.deviceRevision});
        const installed=await CLICK360_V16_STORAGE.getSnapshot(tenant);
        const archive=await new Promise((resolve,reject)=>{
          const open=indexedDB.open('CLICK360_V16_DB');
          open.onerror=()=>reject(open.error);
          open.onsuccess=()=>{
            const db=open.result,tx=db.transaction('tenantSnapshots','readonly');
            const request=tx.objectStore('tenantSnapshots').get(`legacy-archive:${installed.id}:${installed.legacyArchiveHash}`);
            tx.oncomplete=()=>{db.close();resolve(request.result);};
            tx.onabort=()=>{db.close();reject(tx.error);};
          };
        });
        if(installed.source!=='spark_operational_candidate'||await api.hash(archive.content.record)!==await api.hash(before)
          ||await api.hash(archive.content)!==installed.legacyArchiveHash
          ||archive.content.localStorageCopy.primary!==localStorage.getItem('synthetic-legacy-cache'))
          throw Error('SECONDARY_ARCHIVE_INVALID');
        await window.checkHistoricalJournal();
      });
      console.log(`PASS ${name} secondary device, prior PIN_REQUIRED reproduced and local cache archived`);
    }finally{await context.close();}
  }finally{await browser?.close();await device?.close();}
}
