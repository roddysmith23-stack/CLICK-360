// Existing CLICK360 UI and built assets; real Auth/Web SDK/Rules emulators.
// This is partial operational integration, NOT full migration certification.
import {spawn} from 'node:child_process';
import strictAssert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync,createWriteStream} from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {failureReason} from '../qa-spark-emulator-health.mjs';
import '../qa-emulator-process-lifecycle.mjs';
import {assertPortsAvailable,waitForOwnedServices,stopOwnedProcessTree} from './emulator-process-lifecycle.mjs';
import {chromium,webkit} from 'playwright';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {collection,doc,setDoc,getDocFromServer,getDocsFromServer} from 'firebase/firestore';
import '../spark-modular-migration.js';
import '../spark-modular-record-codec.js';
import {certifyShadowPreparation,certifyRecoveryCopy,certifyDevicePreflight} from './spark-migration-shadow-pwa.mjs';
import {certifyRetailReport} from './spark-retail-report-pwa.mjs';
import {certifyStartupAuth} from './startup-auth-pwa.mjs';
import {certifyDeviceHealthUI} from './device-health-pwa.mjs';
import {root,port,firestorePort,authPort,projectId,javaDirs,url,assert,createEmulatorUser,
  seed,readCloud,newAppContext,openSignedIn,emulatorOwnerEmail,emulatorPassword,largeTenantData,stateDocument,
  accountAccess,writeEmulatorConfig} from './r38-emulator-support.mjs';
assert(projectId==='demo-click360-spark-modular','Exact synthetic project required');
const rules=readFileSync(path.join(root,'firestore.spark.rules'),'utf8');
const historicalAssets=execFileSync('git',['show','7d74331^:v16-storage.js'],{cwd:root,encoding:'utf8'})
  .replace('root.CLICK360_V16_STORAGE =','root.QA_HISTORICAL_STORAGE =');
const historicalSync=execFileSync('git',['show','7d74331^:firebase-service.js'],{cwd:root,encoding:'utf8'});
const historicalReceiptCode=historicalSync.slice(historicalSync.indexOf('function snapshotString('),historicalSync.indexOf('function currentPayloadHashes('));
if(process.env.CLICK360_SPARK_UI_WORKER_ONLY==='1'&&process.env.CI==='true')throw Error('FOCUSED_DIAGNOSTIC_CANNOT_REPLACE_REQUIRED_CI');
if(process.env.CLICK360_SPARK_UI_SHADOW_ONLY==='1'&&process.env.CI==='true')throw Error('FOCUSED_DIAGNOSTIC_CANNOT_REPLACE_REQUIRED_CI');
const catalogOnly=process.env.CLICK360_SPARK_UI_CATALOG_ONLY==='1';
if(catalogOnly&&process.env.CI==='true')throw Error('FOCUSED_DIAGNOSTIC_CANNOT_REPLACE_REQUIRED_CI');
const diagnosticBrowser=process.env.CLICK360_SPARK_SHADOW_BROWSER;
if(diagnosticBrowser&&(!['chromium','webkit'].includes(diagnosticBrowser)||process.env.CI==='true'
  ||process.env.CLICK360_SPARK_UI_SHADOW_ONLY!=='1'))throw Error('SHADOW_BROWSER_DIAGNOSTIC_ONLY');
// Keep the real incident's legacy revision marker throughout Spark UI writes.
async function retainLegacyConflict(page){
  return page.evaluate(()=>{
    const identity=click360DebugSyncIdentity();
    const key=`CLICK360_TENANT:${identity.tenantKey}:SYNC_CONFLICT`;
    const value=JSON.stringify({schemaVersion:2,createdAtMs:Date.now(),source:'synthetic_commercial_conflict',
      reason:'synthetic_legacy_revision',remoteRevision:99,baseRevision:98,localRevision:98});
    localStorage.setItem(`CLICK360_TENANT:${identity.tenantKey}:LAST_APPLIED_REMOTE_MATERIAL_HASH`,'synthetic-divergent-legacy-baseline');
    localStorage.setItem(key,value);window.QA_RETAINED_LEGACY_CONFLICT={key,value};
    if(click360GetSyncState({cleanup:false}).status!=='real_conflict')throw Error('SYNTHETIC_LEGACY_CONFLICT_NOT_REPRODUCED');
    if(click360WriteGate().allowed!==false)throw Error('LEGACY_WRITER_CONFLICT_BYPASSED');
    if(click360SparkAccessGate().allowed!==true)throw Error('VERIFIED_SPARK_ACCESS_NOT_READY');
    return true;
  });
}
async function legacyConflictRetained(page){
  assert(await page.evaluate(()=>localStorage.getItem(QA_RETAINED_LEGACY_CONFLICT.key)===QA_RETAINED_LEGACY_CONFLICT.value),
    'Successful modular commands must not clear the original legacy conflict marker');
}
async function certifyProtectedCatalog({browser,label,env,uid,otherBusiness,productId,seedLegacyMirror}){
  const businessIds=[uid,otherBusiness],modules=['products','sales','movements','cashSessions','operationLedger','labelTemplates','labelProfiles'];
  const readCommercialState=()=>seed(env,async db=>{
    const docs=await Promise.all([doc(db,`businesses/${uid}/metadata/storage`),doc(db,`businesses/${uid}/state/main`)]
      .map(ref=>getDocFromServer(ref)));
    const scopes=await Promise.all(businessIds.flatMap(businessId=>modules.map(module=>
      getDocsFromServer(collection(db,`businesses/${uid}/businessUnits/${businessId}/storage/v2/${module}`)))));
    return {docs:docs.map(s=>s.data()),scopes:scopes.map(s=>s.docs.map(d=>[d.id,d.data()]))};
  });
  const before=await readCommercialState(),context=await newAppContext(browser,{width:390,height:844});
  try{
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.click360Auth?.signInWithEmailAndPassword==='function'
      &&!!navigator.serviceWorker?.controller
      &&window.click360ServiceWorkerRelease?.buildSha===window.CLICK360_RELEASE_ASSETS?.['app.js']);
    // Local quantity differs from the frozen and authorized quantity. The
    // unconfirmed receipt must fail the exact mirror proof and stay intact.
    await seedLegacyMirror(page,{stale:true,unconfirmed:true});
    const localBefore=await page.evaluate(()=>{
      const record=window.QA_OLDER_DEVICE_RECORD;
      return {record,state:localStorage.getItem(`CLICK360:V16:STATE:${record.id}`),
        receipt:localStorage.getItem(`CLICK360:V16:CACHEMETA:${record.id}`)};
    });
    strictAssert.equal(localBefore.record.pendingRemoteSync,true);
    strictAssert.equal(localBefore.record.snapshot.products[0].stock,17);
    await page.evaluate(({email,password})=>click360Auth.signInWithEmailAndPassword(email,password),
      {email:emulatorOwnerEmail,password:emulatorPassword});
    await page.waitForFunction(()=>window.click360StartupDiagnostic?.phase==='FAILED');
    strictAssert.match(await page.locator('#c360-startup-support').innerText(),/STARTUP_VERIFY_LOCAL_HANDOFF_SPARK_SECONDARY_LOCAL_REVIEW_REQUIRED/);
    await page.getByText('Diagnóstico de esta copia local',{exact:true}).click();
    await context.setOffline(true);
    await page.getByRole('button',{name:'Comprobar copia local (solo lectura)'}).click();
    const output=page.getByRole('textbox',{name:'Resultado técnico para soporte'});
    await output.waitFor({state:'visible'});
    const rawReport=await output.inputValue(),report=JSON.parse(rawReport);
    strictAssert.equal(report.reviewCode,'LOCAL_SNAPSHOT_DIFFERS');
    strictAssert.equal(report.indexedDb.pendingRemoteSync,true);
    strictAssert.deepEqual(report.indexedDb.blockedPredicates,[]);
    strictAssert.equal(report.journal.enumerationComplete,true);
    strictAssert.equal(report.remoteLedgerChecked,false);
    strictAssert.equal(report.networkRequests,0);
    strictAssert.ok(!rawReport.includes(uid)&&!rawReport.includes(productId)&&!rawReport.includes(emulatorOwnerEmail));
    await context.setOffline(false);
    await page.evaluate(()=>{
      window.QA_PROTECTED_PRINT_CALLS=0;
      window.print=()=>{window.QA_PROTECTED_PRINT_CALLS++;};
    });
    await page.locator('#c360-protected-catalog').click();
    const business=page.locator('#c360-catalog-business'),product=page.locator('#c360-catalog-product');
    await product.locator(`option[value="${productId}"]`).waitFor({state:'attached'});
    await business.selectOption(otherBusiness);
    await product.locator('option[value="other-product"]').waitFor({state:'attached'});
    strictAssert.equal(await product.locator(`option[value="${productId}"]`).count(),0,'A second business cannot borrow the first catalog');
    await business.selectOption(uid);
    await product.locator(`option[value="${productId}"]`).waitFor({state:'attached'});
    await product.selectOption(productId);
    strictAssert.equal(await page.locator('#c360-catalog-stock').innerText(),'Existencias: 2','The blocked local quantity of 17 cannot appear as verified inventory');
    await page.locator('#c360-catalog-template').selectOption('tpl-ahora-si');
    await page.locator('#c360-catalog-quantity').fill('2');
    await page.locator('#c360-catalog-print').click();
    await page.waitForFunction(()=>window.QA_PROTECTED_PRINT_CALLS===1);
    strictAssert.equal(await page.locator('#click360PrintPortal .labelPrintCell.filled').count(),2);
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    const after=await page.evaluate(async()=>{
      const record=await CLICK360_V16_STORAGE.getSnapshot(click360TenantContext);
      return {record,state:localStorage.getItem(`CLICK360:V16:STATE:${record.id}`),
        receipt:localStorage.getItem(`CLICK360:V16:CACHEMETA:${record.id}`),
        writer:!!window.click360SparkOperationalSession,canMutate:click360SparkAccessGate().allowed,
        phase:window.click360SparkBootstrapState?.phase};
    });
    strictAssert.deepEqual(after,{...localBefore,writer:false,canMutate:false,phase:'BLOCKED'},'Consulting and printing preserve the blocked device snapshot byte-for-byte');
    strictAssert.deepEqual(await readCommercialState(),before,'No protected catalog read or print can change commerce');
    await page.evaluate(()=>click360Auth.signOut());
    await page.locator('#c360-startup-local-review').waitFor({state:'detached'});
    await page.locator('#c360-catalog-product').waitFor({state:'detached'});
    await page.locator('#c360-protected-catalog').waitFor({state:'hidden'});
    strictAssert.deepEqual(errors,[]);
    console.log(JSON.stringify({stage:'PROTECTED_CATALOG_PASS',browser:label,tenantIsolated:true,labels:2,
      signedOutViewCleared:true,localSnapshotUnchanged:true,commercialWrites:0,writerInstalled:false}));
  }finally{await context.close();}
}
const output=path.join(root,'output/playwright/spark-operational-ui');mkdirSync(output,{recursive:true});
let ephemeralRange=null;try{ephemeralRange=readFileSync('/proc/sys/net/ipv4/ip_local_port_range','utf8').trim();}catch{}
console.log(JSON.stringify({stage:'SPARK_UI_LISTENER_PREFLIGHT',http:port,firestore:firestorePort,auth:authPort,ephemeralRange}));
await assertPortsAvailable([port,firestorePort,authPort,authPort+10,authPort+20,authPort+30]);
const config=writeEmulatorConfig(),log=createWriteStream(path.join(output,`emulators-${Date.now()}.log`),{flags:'wx'});
const emulators=spawn(path.join(root,'node_modules/.bin/firebase'),['emulators:start','--only','firestore,auth','--project',projectId,'--config',config],
  {cwd:path.dirname(config),detached:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PATH:`${javaDirs.join(':')}:${process.env.PATH}`}});
emulators.stdout.pipe(log);emulators.stderr.pipe(log);
const server=spawn(process.execPath,[path.join(root,'node_modules/http-server/bin/http-server'),'dist','-p',String(port),'-c-1'],{cwd:root,detached:true,stdio:'ignore'});
let env,browsers=[],device;const results=[];
try{
  await waitForOwnedServices([emulators,server],[`http://127.0.0.1:${firestorePort}/`,`http://127.0.0.1:${authPort}/`,url],
    {readLog:()=>{try{return readFileSync(log.path,'utf8').slice(-8000);}catch{return 'EMULATOR_LOG_NOT_YET_AVAILABLE';}}});
  env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:firestorePort,rules}});
  const uid=await createEmulatorUser(),base=`businesses/${uid}/businessUnits/${uid}/storage/v2`,identity={ownerUid:uid,businessId:uid};
  const workerEmail=`spark-worker-${Date.now()}@example.test`,workerUid=await createEmulatorUser(workerEmail);
  const record=async(moduleName,id)=>{
    let data;await seed(env,async db=>{const snap=await getDocFromServer(doc(db,`${base}/${moduleName}/${id}`));assert(!snap.metadata.fromCache,'Fresh server required');data=snap.data();});
    return data?globalThis.CLICK360_SPARK_RECORD_CODEC.unpack(data,{identity,moduleName,recordId:id}):null;
  };
  browsers=[await chromium.launch(),await webkit.launch()];
  for(const [i,browser]of browsers.entries()){
    const label=i?'webkit':'chromium';if(diagnosticBrowser&&diagnosticBrowser!==label)continue;
    console.log(`START served Spark UI ${label}`);
    if(!catalogOnly)await certifyDevicePreflight({browser,env,uid,label});
    if(process.env.CLICK360_SPARK_UI_PREFLIGHT_ONLY==='1'){
      results.push({browser:label,automaticDevicePreflight:true,commercialWrites:0,cutover:false});continue;
    }
    if(!catalogOnly){
      await certifyRecoveryCopy({browser,env,uid,label});
      await certifyShadowPreparation({browser,env,uid,label});
    }
    if(process.env.CLICK360_SPARK_UI_SHADOW_ONLY==='1'){
      results.push({browser:label,shadowPreparation:true,fullOperationalUI:false,cutover:false,productionWrites:0});continue;
    }
    await env.clearFirestore();
    const data=largeTenantData(uid);data.sales=[];data.movements=[];data.cashSessions=[];data.auditLogs=[];
    if(catalogOnly){data.products=data.products.slice(0,5);data.notifications=[];}
    // Use the same valid two-column paper and artwork as the staging print fixture.
    const labelTemplate=data.settings.labelTemplates[0];
    labelTemplate.mediaWidthMm=100;
    labelTemplate.universalDocument.paper.mediaWidthMm=100;
    Object.assign(labelTemplate.universalDocument.objects.find(o=>o.type==='name'),{xMm:2,yMm:25});
    labelTemplate.universalDocument.objects.find(o=>o.type==='price').xMm=2;
    data.products[0]={...data.products[0],code:'SPARK-LIVE',price:30,cardPrice:30,stock:2,qty:2};
    const otherBusiness=`second-${uid}`;
    data.businesses.push({id:otherBusiness,name:'Segundo negocio sintético',status:'activo',type:'ropa',settings:{}});
    data.products.push({id:'other-product',businessId:otherBusiness,code:'OTHER-BUSINESS',name:'Producto aislado',stock:7,qty:7,price:5,cardPrice:5,cost:1});
    await seed(env,async db=>{await setDoc(doc(db,'accountAccess',uid),{...accountAccess(uid),manualLimitOverrides:{businesses:1,workers:1,productsActive:600}});await setDoc(doc(db,'businesses',uid,'state','main'),stateDocument(uid,2,data));
      await setDoc(doc(db,'storageRollout/sparkV1'),{enabled:true,operationalAccess:true,automaticCutover:true,pilotOwnerUids:[uid]});
      await setDoc(doc(db,'businesses',uid,'storageApprovals','runtimePreparation'),{captureHash:'f'.repeat(64)});
    });
    const manifest=await globalThis.CLICK360_SPARK_MIGRATION.plan({ownerUid:uid,snapshot:data,
      identity:stateDocument(uid,1,data).payload.identity,remoteRevision:2});
    await seed(env,async db=>{
      for(const row of manifest.records)await setDoc(doc(db,row.path),row.content);
      const approval={ownerUid:uid,sourceHash:manifest.sourceHash,buildSha:'2875f6e7496f',businessIds:[uid,otherBusiness]};
      await setDoc(doc(db,`businesses/${uid}/metadata/storage`),{...approval,schemaVersion:2,storageMode:'modular',phase:'MODULAR',recordVersion:5,semanticEquality:'PASS',reconstructedHash:manifest.sourceHash,remoteHash:manifest.sourceHash,remoteRevision:2,sourceDeviceId:'original'});
      await setDoc(doc(db,`businesses/${uid}/storageApprovals/cutover`),approval);
      await setDoc(doc(db,`businesses/${uid}/storageApprovals/runtimePreparation`),{...approval,captureHash:'f'.repeat(64),journalHash:'a'.repeat(64)});
      for(const [moduleName,id,extra]of [['metadata','runtime',{summaryVersion:1,openCashSessionId:''}]]){
        const flat={...extra,id,ownerUid:uid,businessId:uid,tenantKey:`owner:${uid}:business:${uid}`,storageSchemaVersion:2,module:moduleName,recordVersion:1};
        await setDoc(doc(db,`${base}/${moduleName}/${id}`),await globalThis.CLICK360_SPARK_RECORD_CODEC.pack(flat,{identity,moduleName,recordId:id}));
        const otherIdentity={ownerUid:uid,businessId:otherBusiness};
        await setDoc(doc(db,`businesses/${uid}/businessUnits/${otherBusiness}/storage/v2/${moduleName}/${id}`),
          await globalThis.CLICK360_SPARK_RECORD_CODEC.pack({...flat,businessId:otherBusiness,tenantKey:`owner:${uid}:business:${otherBusiness}`},
            {identity:otherIdentity,moduleName,recordId:id}));
      }
    });
    const seedLegacyMirror=(page,{stale=false,unconfirmed=false}={})=>page.evaluate(async ({payload,stale,unconfirmed})=>{
      const context={...payload.identity,authUid:payload.identity.ownerUid};
      click360SetTenantContext(context,{deferLocalLoad:true});
      const old=structuredClone(payload.data);
      if(stale)old.products[0].stock=old.products[0].qty=17;
      click360ApplyTenantState({...old,identity:payload.identity},context);
      await click360MarkTenantCacheSynced({revision:stale?1:2,operationId:'synthetic-frozen-legacy-mirror'});
      const record=await CLICK360_V16_STORAGE.getSnapshot(context);
      if(record?.source!=='cloud_confirmed'||record.pendingRemoteSync)throw Error('TEST_LEGACY_MIRROR_REQUIRED');
      if(unconfirmed){
        const source='local_change';
        const cache=click360ReadSecondaryLegacyCache();
        const metadataKey=`CLICK360:V16:CACHEMETA:${record.id}`;
        if(!cache?.metadata||localStorage.getItem(metadataKey)!==cache.metadata)throw Error('TEST_LEGACY_RECEIPT_REQUIRED');
        localStorage.setItem(metadataKey,JSON.stringify({...JSON.parse(cache.metadata),source,pendingRemoteSync:true}));
        await CLICK360_V16_STORAGE.putSnapshot(context,record.snapshot,{source,deviceRevision:record.deviceRevision,
          baseRevision:2,pendingRemoteSync:true});
      }
      // Keep the date check independent of the sales fixture's working date.
      await CLICK360_V16_STORAGE.putWorkingDate(context,payload.data.businesses[1].id,'2026-09-03');
      if(stale||unconfirmed)window.QA_OLDER_DEVICE_RECORD=await CLICK360_V16_STORAGE.getSnapshot(context);
    },{payload:stateDocument(uid,2,data).payload,stale,unconfirmed});
    async function seedHistoricalMirror(page){
      await seedLegacyMirror(page,{});
      await page.addScriptTag({content:historicalAssets});
      await page.addScriptTag({content:`(() => {const safeJsonParse=JSON.parse;${historicalReceiptCode}
        window.QA_HISTORICAL_MATERIAL=materialPayloadHash;})();`});
      await page.evaluate(async payload=>{
        const context={...payload.identity,authUid:payload.identity.ownerUid};
        const record=await CLICK360_V16_STORAGE.getSnapshot(context);
        const snapshot=record.snapshot;
        const receipt={source:'cloud_confirmed',pendingRemoteSync:false,baseRevision:2,
          operationId:'remote_hydrate',payloadHash:JSON.stringify(payload)};
        await QA_HISTORICAL_STORAGE.putSnapshot(context,snapshot,{...receipt,revision:2,materialHash:QA_HISTORICAL_MATERIAL(payload)});
        localStorage.setItem(`CLICK360:V16:CACHEMETA:${record.id}`,JSON.stringify({...receipt,tenantKey:context.tenantKey}));
        const historical=await CLICK360_V16_STORAGE.getSnapshot(context);
        if(['deviceRevision','cloudCapacityBlocked','pendingOperations'].some(k=>Object.hasOwn(historical,k)))
          throw Error('HISTORICAL_WRITER_MUST_NOT_INVENT_FIELDS');
        const recovery=await CLICK360_SPARK_RECOVERY.open({ownerUid:context.ownerUid,resolveUser:()=>({uid:context.ownerUid})});
        try{await recovery.deviceIdentity();}finally{recovery.close();}
        window.QA_OLDER_DEVICE_RECORD=historical;
      },stateDocument(uid,2,data).payload);
    }
    await certifyProtectedCatalog({browser,label,env,uid,otherBusiness,productId:data.products[0].id,seedLegacyMirror});
    if(catalogOnly){results.push({browser:label,protectedCatalog:true,commercialWrites:0});continue;}
    device=await openSignedIn(browser,{width:390,height:844},undefined,{beforeSignIn:page=>seedLegacyMirror(page,{stale:true})});
    const page=device.page;
    assert(await page.evaluate(async businessId=>{
      const record=await CLICK360_V16_STORAGE.getSnapshot(click360TenantContext);
      return record?.source==='spark_operational_candidate'&&!!record.legacyArchiveHash
        &&record.uiWorkingDates[businessId]==='2026-09-03';
    },otherBusiness),'A previously used device opens the modular account without migration pins and retains its saved working date');
    const workerProof=await page.evaluate(()=>({controlled:!!navigator.serviceWorker.controller,
      sameRelease:click360ServiceWorkerRelease.buildSha===CLICK360_RELEASE_ASSETS['app.js']}));
    assert(workerProof.controlled&&workerProof.sameRelease,'Actual installed worker must match the served app before signing in');
    assert(await page.evaluate(()=>window.click360FirestoreTransport==='long_polling'),'Use the real app SDK transport, never a harness-only override');
    assert(await page.evaluate(()=>!!window.click360SparkOperationalSession&&window.click360SparkBootstrapState?.phase==='READY'),'Authentication automatically connects the modular PWA before any commercial action');
    assert(await page.evaluate(()=>{
      const record=window.QA_OLDER_DEVICE_RECORD;
      const productId=record.snapshot.products[0].id;
      window.dispatchEvent(new StorageEvent('storage',{key:`CLICK360:V16:STATE:${record.id}`,
        newValue:JSON.stringify(record.snapshot)}));
      return click360GetTenantState().products.find(p=>p.id===productId)?.stock===2;
    }),'A concurrent legacy localStorage event cannot replace authoritative modular views');
    await certifyStartupAuth({browser,uid,label,output});
    device.lifecycle=[];
    page.on('crash',()=>device?.lifecycle?.push({event:'page_crash',at:Date.now()}));
    page.on('close',()=>device?.lifecycle?.push({event:'page_close',at:Date.now()}));
    browser.on('disconnected',()=>console.error(JSON.stringify({browser:label,event:'browser_disconnected',at:Date.now()})));
    assert(await page.evaluate(()=>click360GetTenantState().legalAcceptances?.some(a=>a.id==='legal-qa')),
      'Restore existing consent from its actual configuration source path; do not waive the legal gate');
    const legacyBefore=await readCloud(env,uid);
    await retainLegacyConflict(page);
    await certifyDeviceHealthUI({page,label,output});
    let restarted=page;
    if(process.env.CLICK360_SPARK_UI_WORKER_ONLY!=='1'){
    await page.evaluate(async({projectId,uid})=>{
      window.addEventListener('click360-spark-operation-status',event=>{window.SPARK_UI_STATUS=event.detail;});
      const session=window.click360SparkOperationalSession;
      window.click360SparkOperationalSession={...session,commit:async request=>{
        try{const result=await session.commit(request);window.SPARK_UI_COMMIT=result;return result;}
        catch(error){window.SPARK_UI_COMMIT={error:error.message};throw error;}
      }};
    },{projectId,uid});
    const resetStatus=()=>page.evaluate(()=>{window.SPARK_UI_STATUS=null;window.SPARK_UI_COMMIT=null;});
    const confirmed=async()=>{
      await page.waitForFunction(()=>window.SPARK_UI_STATUS?.status==='CONFIRMED'||window.SPARK_UI_COMMIT);
      assert(await page.evaluate(()=>window.SPARK_UI_STATUS?.status==='CONFIRMED'),JSON.stringify(await page.evaluate(()=>window.SPARK_UI_COMMIT)));
    };
    await page.evaluate(()=>{location.hash='#settings';});
    await page.locator('#bizName').fill('Negocio modular configurado');
    await page.locator('#bizRuc').fill('0000000000');await resetStatus();await page.locator('#saveBiz').click();await confirmed();
    assert((await record('config','main')).name==='Negocio modular configurado','Actual business profile saves config/main, not legacy');
    assert((await record('config','main')).settings.ruc==='0000000000','Actual fiscal profile survives authoritative projection');
    assert((await readCloud(env,uid)).revision===legacyBefore.revision,'Business settings do not write legacy');
    await page.evaluate(()=>{location.hash='#crm';});await page.locator('#newCustomerBtn').click();
    await page.locator('#customerName').fill('Cliente modular sintético');await page.locator('#customerPhoneCrm').fill('000');
    await page.locator('#customerNotes').fill('Solo fixture');await resetStatus();await page.locator('#customerForm button[type="submit"]').click();await confirmed();
    await legacyConflictRetained(page);
    const customer=await page.evaluate(()=>click360GetTenantState().settings.customers.find(c=>c.name==='Cliente modular sintético'));
    assert((await record('customers',customer.id)).name===customer.name,'Real customer form persists individual record');
    await page.locator(`[data-customer-edit="${customer.id}"]`).click();await page.locator('#customerNotes').fill('Edición sintética');
    await resetStatus();await page.locator('#customerForm button[type="submit"]').click();await confirmed();
    assert((await record('customers',customer.id)).notes==='Edición sintética'&&(await record('customers',customer.id)).recordVersion===2,'Real edit preserves identity and advances revision');
    await resetStatus();await page.locator(`[data-customer-delete="${customer.id}"]`).click();await confirmed();
    const deletedCustomer=await record('customers',customer.id);
    assert(deletedCustomer.deleted===true&&deletedCustomer.recordVersion===3&&deletedCustomer.notes==='Edición sintética','Real delete preserves historical fields in an individual tombstone');
    assert(await page.evaluate(id=>click360GetTenantState().settings.customers.some(c=>c.id===id&&c.deleted===true),customer.id),'Tombstone remains durable locally');
    assert(await page.locator(`[data-customer-delete="${customer.id}"]`).count()===0,'Deleted customer disappears from actual list, not historical storage');
    await page.evaluate(()=>{location.hash='#inventory';});await page.locator('#newProduct').waitFor();
    // These are the existing product editor/stock fields, not a demonstration UI.
    await page.locator('#newProduct').click();await page.locator('#pCode').fill('SPARK-NEW');await page.locator('#pName').fill('Nuevo sintético modular');
    await page.locator('#pQty').fill('10');await page.locator('#pCost').fill('2');await page.locator('#pPrice').fill('12');await page.locator('#pCardPrice').fill('12');
    await resetStatus();await page.locator('#productForm button[type="submit"]').click();await confirmed();
    const created=await page.evaluate(()=>click360GetTenantState().products.find(p=>p.code==='SPARK-NEW'));
    assert((await record('products',created.id)).stock===10,'Product opening stock persisted once');
    await page.evaluate(()=>{
      window.QA_LABEL_PRINT_CALLS=0;
      window.print=()=>{window.QA_LABEL_PRINT_CALLS++;};
    });
    await page.locator('#productSearch').fill('SPARK-NEW');
    await page.locator(`[data-quick-print="${created.id}"]`).click();
    await page.locator('#quickLabelQuantity').fill('2');
    await page.locator('#quickLabelConfirm').click();
    await page.waitForFunction(()=>window.QA_LABEL_PRINT_CALLS===1);
    assert(await page.locator('#click360PrintPortal .labelPrintCell.filled').count()===2,
      'Modular inventory sends exactly the requested number of labels to the browser');
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    assert((await record('products',created.id)).stock===10,'Printing labels does not change server inventory');
    await page.locator(`[data-label="${created.id}"]`).click();
    await page.locator('#quickLabelHomeEdit').click();
    const paperPanel=page.locator('.ulcLeft');
    if(!await paperPanel.evaluate(panel=>panel.open))await paperPanel.locator('summary').first().click();
    await page.locator('#ulcContentRotation').selectOption('90');
    await page.removeAllListeners('dialog');
    page.once('dialog',dialog=>dialog.accept('Plantilla modular sintética'));
    await resetStatus();await page.locator('#ulcSaveTemplateAsNew').click();await confirmed();
    page.on('dialog',dialog=>dialog.accept().catch(()=>{}));
    const savedTemplate=await page.evaluate(()=>click360GetTenantState().settings.labelTemplates.find(t=>t.name==='Plantilla modular sintética'));
    assert(savedTemplate?.id,'The actual editor projects its confirmed template');
    const serverTemplate=await record('labelTemplates',savedTemplate.id);
    const templateLedger=await record('operationLedger',serverTemplate.lastOperationId);
    assert(serverTemplate.universalDocument.paper.contentRotation===90&&serverTemplate.universalDocument.paper.mediaWidthMm===100
      &&templateLedger.kind==='scoped_settings'&&templateLedger.result.settingsId===savedTemplate.id,'Rotation survives a real modular template write with the carrier unchanged');
    assert((await readCloud(env,uid)).revision===legacyBefore.revision,'Creating a design cannot update legacy');
    await page.locator('#modalRoot .ulcHeader [data-close]').click();
    await page.locator('#productSearch').fill('SPARK-NEW');await page.locator(`[data-edit="${created.id}"]`).click();
    await page.locator('#pName').fill('Editado sintético modular');await resetStatus();await page.locator('#productForm button[type="submit"]').click();await confirmed();
    assert((await record('products',created.id)).name==='Editado sintético modular','Product metadata edit committed');
    await page.locator('#productSearch').fill('SPARK-NEW');await page.locator(`[data-edit="${created.id}"]`).click();
    await page.locator('#pQty').fill('11');await page.locator('#pName').fill('Edición y stock atómicos');
    await resetStatus();await page.locator('#productForm button[type="submit"]').click();await confirmed();
    const compoundProduct=await record('products',created.id);
    assert(compoundProduct.stock===11&&compoundProduct.name==='Edición y stock atómicos','Same form commits metadata and stock atomically');
    const compoundOp=await page.evaluate(()=>click360GetTenantState().products.find(p=>p.code==='SPARK-NEW').lastOperationId);
    assert((await record('movements',compoundOp)).quantityDelta===1,'Compound form produces one exact adjustment movement');
    await resetStatus();
    await page.evaluate(()=>{location.hash='#cash';});await page.locator('#startDayBtnCash').waitFor();
    await page.locator('#apertureAmountInput').fill('0');await page.locator('#startDayBtnCash').click();
    await confirmed();
    const session=await page.evaluate(()=>window.click360GetTenantState().cashSessions.find(s=>s.status==='open'));
    assert(session?.id,'Existing UI opened exact session');assert((await record('cashSessions',session.id)).openingAmount===0,'Server opening confirmed');
    await page.evaluate(()=>{location.hash='#sell';});await page.locator('#manualCode').waitFor();
    await page.locator('#manualCode').fill('SPARK-LIVE');await page.locator('#addCode').click();
    await page.locator('#payMethod').selectOption('Transferencia');
    await resetStatus();await page.locator('#chargeBtn').click();await confirmed();
    const sale=await page.evaluate(()=>window.click360GetTenantState().sales.at(-1));
    assert(sale?.operationId,'Existing UI created sale command');
    const serverSale=await record('sales',sale.operationId),movement=await record('movements',sale.operationId),product=await record('products',data.products[0].id);
    assert(serverSale.total===30&&movement.amount===30&&product.stock===1&&product.qty===1,'Exact atomic sale/movement/stock');
    assert(serverSale.cashSessionId===session.id,'Exact session');
    await page.locator('#doneSaleBtn').waitFor({state:'visible'});await page.locator('#doneSaleBtn').click();
    for(const method of ['Apartado','Pendiente']){
      await page.locator('#manualCode').fill('SPARK-NEW');await page.locator('#addCode').click();await page.locator('#payMethod').selectOption(method);
      await page.locator('#customer').fill('Cliente sintético');await page.locator('#customerPhone').fill('0000000000');
      await page.locator('#customerCedula').fill('SYNTHETIC-ONLY');
      if(method==='Apartado'){
        await page.locator('#layawayDueDate').fill('2026-12-31');
        await page.locator('#layawayTermsAccepted').check();await page.locator('#layawayInitialMethod').selectOption('Transferencia');await page.locator('#cashReceived').fill('2');
      }
      await resetStatus();await page.locator('#chargeBtn').click();await confirmed();
      const createdSale=await page.evaluate(()=>click360GetTenantState().sales.at(-1));
      const saleRecord=await record('sales',createdSale.operationId),receipt=await record('movements',createdSale.operationId);
      assert(saleRecord.total===12&&saleRecord.received===(method==='Apartado'?2:0)&&receipt.amount===saleRecord.received,'Deposit/zero payment is not full sale amount');
      if(method==='Apartado'){
        const local=await page.evaluate(id=>click360GetTenantState().layaways.find(l=>l.saleId===id),createdSale.id);
        const remote=await record('layaways',local.id);
        assert(remote.saleId===createdSale.operationId&&remote.balance===10,'Exact local/remote reservation relationships');
      }
      await page.locator('#doneSaleBtn').waitFor({state:'visible'});await page.locator('#doneSaleBtn').click();
    }
    assert((await record('products',created.id)).stock===9,'Reservation and pending sale each decrement exactly once');
    assert((await record('cashSessions',session.id)).paymentTotals.transfer===32,'Only actual receipts counted in session');
    await page.evaluate(()=>{location.hash='#debtors';});
    for(const [method,amount]of [['Apartado',3],['Pendiente',4]]){
      const receivable=await page.evaluate(method=>click360GetTenantState().sales.find(s=>s.method===method),method);
      await page.locator(`button[onclick*="payLayaway('${receivable.id}')"]`).click();
      await page.locator('#layawayPaymentAmount').fill(String(amount));await page.locator('#layawayPaymentMethod').selectOption('Transferencia');
      await resetStatus();await page.locator('#confirmLayawayPayment').click();await confirmed();
      const remote=await record('sales',receivable.storageRecordId),local=await page.evaluate(id=>click360GetTenantState().sales.find(s=>s.id===id),receivable.id);
      assert(remote.balance===receivable.balance-amount&&local.balance===remote.balance,'Actual payment modal commits the exact outstanding balance');
      const operation=local.payments.at(-1).operationId,receipt=await record('movements',operation);
      assert(receipt.amount===amount&&receipt.cashSessionId===session.id&&receipt.saleId===receivable.storageRecordId,'Receipt belongs to exact payment session, not original sale replay');
      if(method==='Apartado')assert((await record('layaways',receivable.layawayId)).balance===remote.balance,'Reservation and sale balances atomic');
    }
    assert((await record('products',created.id)).stock===9,'Subsequent payments must never discount stock');
    assert((await record('cashSessions',session.id)).saleCount===3,'Subsequent payments must never recount sales');
    const reservation=await page.evaluate(()=>click360GetTenantState().sales.find(s=>s.method==='Apartado'));
    await page.locator(`button[onclick*="payLayaway('${reservation.id}')"]`).click();
    await page.locator('#layawayPaymentAmount').fill(String(reservation.balance));
    await page.locator('#layawayPaymentMethod').selectOption('Transferencia');
    await resetStatus();await page.locator('#confirmLayawayPayment').click();await confirmed();
    const deliveryFinancial={sale:await record('sales',reservation.storageRecordId),
      session:await record('cashSessions',session.id),product:await record('products',created.id)};
    for(const nextStatus of ['ready_for_pickup','picked_up']){
      await page.locator('#layawayStatusFilter').selectOption('all');
      await resetStatus();
      await page.locator(`button[onclick*="markLayawayStatus('${reservation.layawayId}','${nextStatus}')"]`).click();
      await confirmed();
      const operationId=await page.evaluate(()=>SPARK_UI_STATUS.operationId);
      assert((await record('layaways',reservation.layawayId)).status===nextStatus,'Actual delivery action persists exact reservation status');
      assert((await record('operationLedger',operationId)).kind==='layaway_status');
      assert(await record('movements',operationId)===null,'Delivery cannot manufacture a payment movement');
      strictAssert.deepEqual({sale:await record('sales',reservation.storageRecordId),
        session:await record('cashSessions',session.id),product:await record('products',created.id)},deliveryFinancial,
      'Delivery cannot mutate sales, stock or session counters');
    }
    // Real cancellation UI: preserve both the initial receipt and a later
    // abono; append compensation once and restore the exact stock/session.
    const cancellationBefore=await record('cashSessions',session.id);
    await page.evaluate(()=>{location.hash='#inventory';});await page.locator('#newProduct').click();
    await page.locator('#pCode').fill('SPARK-CANCEL');await page.locator('#pName').fill('Producto compensación');
    await page.locator('#pQty').fill('5');await page.locator('#pCost').fill('2');await page.locator('#pPrice').fill('10');await page.locator('#pCardPrice').fill('10');
    await resetStatus();await page.locator('#productForm button[type="submit"]').click();await confirmed();
    const cancellationProduct=await page.evaluate(()=>click360GetTenantState().products.find(p=>p.code==='SPARK-CANCEL'));
    await page.evaluate(()=>{location.hash='#sell';});await page.locator('#manualCode').fill('SPARK-CANCEL');await page.locator('#addCode').click();
    await page.locator('#payMethod').selectOption('Apartado');await page.locator('#customer').fill('Cliente compensación');
    await page.locator('#customerPhone').fill('0000000000');await page.locator('#customerCedula').fill('SYNTHETIC-ONLY');
    await page.locator('#layawayDueDate').fill('2026-12-31');await page.locator('#layawayTermsAccepted').check();
    await page.locator('#layawayInitialMethod').selectOption('Transferencia');await page.locator('#cashReceived').fill('2');
    await resetStatus();await page.locator('#chargeBtn').click();await confirmed();
    const cancellationSale=await page.evaluate(()=>click360GetTenantState().sales.at(-1));
    await page.locator('#doneSaleBtn').click();await page.evaluate(()=>{location.hash='#debtors';});
    await page.locator(`button[onclick*="payLayaway('${cancellationSale.id}')"]`).click();
    await page.locator('#layawayPaymentAmount').fill('3');await page.locator('#layawayPaymentMethod').selectOption('Efectivo');
    await resetStatus();await page.locator('#confirmLayawayPayment').click();await confirmed();
    const cancellationSource=await record('sales',cancellationSale.storageRecordId),receiptId=cancellationSource.payments.at(-1).operationId;
    const receiptBefore={initial:await record('movements',cancellationSale.operationId),later:await record('movements',receiptId)};
    page.removeAllListeners('dialog');page.on('dialog',dialog=>dialog.accept(dialog.type()==='prompt'?'Corrección sintética sin pérdida':undefined).catch(()=>{}));
    await resetStatus();await page.locator(`button[onclick*="cancelSale('${cancellationSale.id}')"]`).click();await confirmed();
    const cancelledSale=await record('sales',cancellationSale.storageRecordId),compensationId=cancelledSale.cancelOperationId;
    assert(cancelledSale.status==='cancelled'&&(await record('products',cancellationProduct.id)).stock===5,'Actual cancellation restores stock exactly once');
    strictAssert.deepEqual({initial:await record('movements',cancellationSale.operationId),later:await record('movements',receiptId)},receiptBefore,'Actual cancellation preserves all original receipts and amounts');
    const cancelledSession=await record('cashSessions',session.id);
    for(const field of ['saleCount','salesTotal','itemCount','taxTotal','cashBalance','paymentTotals'])strictAssert.deepEqual(cancelledSession[field],cancellationBefore[field]);
    assert((await record('movements',`${compensationId}-rev`)).amount===5,'Exactly received deposit plus abono is compensated, not full sale total');
    await page.evaluate(id=>window.cancelSale(id),cancellationSale.id);
    assert((await record('products',cancellationProduct.id)).stock===5,'Second cancellation UI invocation cannot restore stock twice');
    const cancellationState=await page.evaluate(()=>click360SparkOperationalSession.health());
    assert(cancellationState.pendingCount===0&&cancellationState.unknownCount===0,'Actual cancellation leaves no unknown or pending financial operation');
    await page.waitForFunction(()=>!click360SparkOperationalSession.isBusy()&&!click360SparkCoordinator.isBusy());
    const cancellationReport=await certifyRetailReport(page,{ownerUid:uid,businessId:uid,from:session.date,to:session.date});
    assert(cancellationReport.sold===54&&cancellationReport.tickets===3,'Complete server report excludes cancelled sale but retains its history');
    await page.evaluate(()=>{location.hash='#cash';});await page.locator('#newMove').click();
    await page.locator('#mKind').selectOption('ingreso');await page.locator('#mAmount').fill('5');await page.locator('#mNote').fill('Ingreso sintético Spark');
    await resetStatus();await page.locator('#moveForm button[type="submit"]').click();await confirmed();
    const cashSession=await record('cashSessions',session.id);
    assert(cashSession.cashBalance===5&&cashSession.incomeCash===5,'Cash movement/session atomic delta');
    const originalManual=await page.evaluate(()=>click360GetTenantState().movements.find(m=>m.note==='Ingreso sintético Spark'));
    const financialBefore=await page.evaluate(()=>({sales:click360GetTenantState().sales,products:click360GetTenantState().products}));
    let editableId=originalManual.id;
    for(const amount of ['7','5']){
      await page.evaluate(id=>window.editMovement(id),editableId);
      // Same-data durable replacement detaches the modal's captured object.
      // The live handler must rebind it, not persist an unlinked reversal.
      await page.evaluate(()=>click360PersistSparkCandidate(click360GetTenantState(),
        {operationId:'synthetic-modal-durable-refresh',pendingRemoteSync:false}));
      await page.locator('#emAmount').fill(amount);await resetStatus();
      await page.locator('#editMoveForm button[type="submit"]').click();await confirmed();
      const preserved=await record('movements',editableId);
      assert(preserved.compensatedByOperationId&&preserved.reversalMovementId,'Real edit appends a compensating operation');
      editableId=preserved.replacementMovementId;
    }
    assert((await record('movements',originalManual.id)).amount===5,'Original manual amount is never zeroed or replaced');
    await page.locator('#newMove').click();await page.locator('#mKind').selectOption('egreso');
    await page.locator('#mAmount').fill('3');await page.locator('#mNote').fill('Gasto para anular sin borrar');
    await resetStatus();await page.locator('#moveForm button[type="submit"]').click();await confirmed();
    const expense=await page.evaluate(()=>click360GetTenantState().movements.find(m=>m.note==='Gasto para anular sin borrar'));
    await resetStatus();await page.evaluate(id=>window.deleteMovement(id),expense.id);await confirmed();
    const cancelledExpense=await record('movements',expense.id),reversal=await record('movements',cancelledExpense.reversalMovementId);
    assert(cancelledExpense.amount===3&&reversal.amount===3&&reversal.compensationSign===-1,'Real cancellation preserves original and exact compensation');
    assert((await record('cashSessions',session.id)).cashBalance===5,'UI correction and cancellation leave authoritative cash exact');
    strictAssert.deepEqual(await page.evaluate(()=>({sales:click360GetTenantState().sales,products:click360GetTenantState().products})),financialBefore,
      'Manual corrections cannot create sales or stock deltas');
    // Real financial commit succeeds under client Rules; lose only its
    // response and all immediate confirmation reads. No server state is faked.
    await page.evaluate(reportId=>{
      const db=firebase.firestore(),original=db.runTransaction.bind(db);let responseLost=false;
      window.SPARK_RESTORE_TRANSACTION_TRANSPORT=()=>{db.runTransaction=original;};
      db.runTransaction=async(...args)=>{
        if(responseLost)throw Object.assign(Error('SYNTHETIC_CONFIRMATION_UNAVAILABLE'),{code:'unavailable'});
        const result=await original(...args);
        if(result?.operationId===reportId&&result.status==='committed'){
          responseLost=true;throw Object.assign(Error('SYNTHETIC_RESPONSE_LOST_AFTER_REAL_COMMIT'),{code:'unavailable'});
        }
        return result;
      };
    },`report-${session.id}-${cashSession.closeCycle}`);
    await page.locator('#closeDayBtn').click();await page.locator('#efectivoFisico').fill('5');
    await resetStatus();await page.locator('#closeDaySubmitBtn').click();
    await page.waitForFunction(()=>window.SPARK_UI_COMMIT);
    assert(await page.evaluate(()=>SPARK_UI_COMMIT.pending&&!SPARK_UI_COMMIT.operationalCloudConfirmed
      &&SPARK_UI_STATUS.status==='UNKNOWN'),'Lost response cannot be called cloud confirmed');
    const closed=await record('cashSessions',session.id),closeReport=await record('dailyReports',closed.reportId);
    assert(closed.status==='closed'&&closeReport.cashSessionId===session.id,'Exact cash session/report closed');
    assert((await page.evaluate(()=>click360SparkOperationalSession.health())).unknownCount===1,'Complete durable journal retains uncertain close');
    await page.evaluate(()=>SPARK_RESTORE_TRANSACTION_TRANSPORT());
    await page.evaluate(target=>click360SparkOperationalSession.verifyCashClose(target),{businessId:uid,cashSessionId:session.id,date:session.date});
    await confirmed();
    assert(closeReport.saleCount===3&&closeReport.total===54&&closeReport.totalItems===3
      &&closeReport.paymentTotals.transfer===46&&closeReport.paymentTotals.receivablePayments===16&&closeReport.theoreticalCash===5&&closeReport.declaredCash===5,'Authoritative close counters');
    assert((await record('products',created.id)).stock===9&&(await record('products',data.products[0].id)).stock===1,'Cash close cannot decrement stock again');
    const localReport=await page.evaluate(id=>click360GetTenantState().dailyReports.find(r=>r.id===id),closed.reportId);
    assert(localReport.productQuantity===3&&localReport.paymentTotals.transfer===46&&localReport.paymentTotals.receivablePayments===16&&!localReport.html,'Derived report uses authoritative compact data');
    const existingClose=await page.evaluate(target=>window.click360SparkOperationalSession.verifyCashClose(target),
      {businessId:uid,cashSessionId:session.id,date:session.date});
    assert(existingClose.closed&&existingClose.source==='server'&&existingClose.reportId===closed.reportId,'Retry preflight recognizes and durably projects existing close');
    assert((await record('dailyReports',closed.reportId)).operationId===existingClose.operationId,'Recovery cannot create another close');
    const closeAudit=await record('auditEvents',`audit-${existingClose.operationId}`);
    assert(closeAudit.action==='cash_close'&&closeAudit.operationId===existingClose.operationId,'Lost-response recovery reconstructs audit from ledger');
    await page.locator('#modalRoot [data-close]').first().click();
    await page.evaluate(()=>{location.hash='#cash';});
    await page.locator('#reopenCashBtn').waitFor({state:'visible'});
    page.removeAllListeners('dialog');
    page.on('dialog',dialog=>dialog.accept(dialog.type()==='prompt'?'Continuar jornada sintética':undefined).catch(()=>{}));
    await resetStatus();await page.locator('#reopenCashBtn').click();await confirmed();
    const successor=await page.evaluate(()=>click360GetTenantState().cashSessions.find(s=>s.status==='open'));
    assert(successor.id!==session.id&&successor.date===session.date&&successor.openingAmount===5
      &&successor.saleCount===0&&successor.salesTotal===0,'Actual reopen creates a separate session from the exact declared closing cash');
    assert(JSON.stringify(await record('cashSessions',session.id))===JSON.stringify(closed),'New session cannot alter the preceding closed session');
    assert((await record('dailyReports',closed.reportId)).status==='reopened'
      &&(await record('dailyReports',closed.reportId)).total===54,'Previous report retains its financial totals');
    const previousCloseAgain=await page.evaluate(target=>click360SparkOperationalSession.verifyCashClose(target),
      {businessId:uid,cashSessionId:session.id,date:session.date});
    assert(previousCloseAgain.closed&&previousCloseAgain.operationId===existingClose.operationId,
      'A reopened historical report cannot cause a confirmed preceding close to be repeated');
    assert((await record('movements',successor.operationId||successor.lastOperationId)).amount===5,'Exactly one new opening movement');
    await page.locator('#closeDayBtn').click();await page.locator('#efectivoFisico').fill('5');await resetStatus();
    await page.locator('#closeDaySubmitBtn').click();await confirmed();
    const successorClosed=await record('cashSessions',successor.id),successorReport=await record('dailyReports',successorClosed.reportId);
    assert(successorReport.saleCount===0&&successorReport.total===0&&successorReport.declaredCash===5,
      'Closing a successor does not recount preceding sales');
    assert((await record('products',created.id)).stock===9&&(await record('products',data.products[0].id)).stock===1,
      'Reopening and closing never repeat inventory deductions');
    await page.locator('#modalRoot [data-close]').first().click();
    // The existing working-date control, not a DEV-only domain command.
    await page.locator('#workingDateInput').fill('2026-09-03');
    await page.locator('#workingDateInput').dispatchEvent('change');
    await page.locator('#apertureAmountInput').fill('0');await resetStatus();await page.locator('#startDayBtnCash').click();await confirmed();
    const historical=await page.evaluate(()=>click360GetTenantState().cashSessions.find(s=>s.status==='open'));
    assert(historical.id!==session.id&&historical.date==='2026-09-03','Historical working date opens a different exact session');
    await page.evaluate(()=>{location.hash='#sell';});await page.locator('#manualCode').fill('SPARK-LIVE');await page.locator('#addCode').click();
    await page.locator('#payMethod').selectOption('Transferencia');await resetStatus();await page.locator('#chargeBtn').click();await confirmed();
    const historicalSale=await page.evaluate(()=>click360GetTenantState().sales.at(-1));
    const historicalSaleRecord=await record('sales',historicalSale.operationId),historicalMove=await record('movements',historicalSale.operationId);
    assert(historicalSaleRecord.date==='2026-09-03'&&historicalMove.date==='2026-09-03'
      &&historicalSaleRecord.cashSessionId===historical.id&&historicalMove.cashSessionId===historical.id,'Historical sale/movement use exact date and session');
    await page.locator('#doneSaleBtn').click();await page.evaluate(()=>{location.hash='#cash';});
    await page.locator('#closeDayBtn').click();await page.locator('#efectivoFisico').fill('0');await resetStatus();
    await page.locator('#closeDaySubmitBtn').click();await confirmed();
    const historicalClosed=await record('cashSessions',historical.id),historicalReport=await record('dailyReports',historicalClosed.reportId);
    assert(historicalReport.saleCount===1&&historicalReport.total===30&&historicalReport.cashSessionId===historical.id
      &&historicalReport.date==='2026-09-03','Historical close excludes sales from the other session');
    assert((await record('products',data.products[0].id)).stock===0&&(await record('dailyReports',closed.reportId)).total===54,'Historical operation changes stock once and preserves earlier report');
    await page.evaluate(()=>{location.hash='#inventory';});await page.locator('#productSearch').fill('SPARK-NEW');
    await resetStatus();await page.locator(`[data-del="${created.id}"]`).click();await confirmed();
    const deletedProduct=await record('products',created.id);
    assert(deletedProduct.deleted===true&&deletedProduct.stock===9,'Actual delete preserves stock after the two previously confirmed sales');
    assert(await page.evaluate(id=>!click360GetTenantState().products.some(p=>p.id===id)
      &&click360GetTenantState().deletedProducts.some(p=>p.id===id&&p.deleted===true),created.id),'Existing catalog hides the deleted record and durably retains its tombstone');
    const health=await page.evaluate(()=>window.click360SparkOperationalSession.health());
    assert(health.pendingCount===0&&health.unknownCount===0&&health.projectionPendingCount===0,'Durable local projection completed');
    await legacyConflictRetained(page);
    assert(JSON.stringify(await readCloud(env,uid))===JSON.stringify(legacyBefore),'No legacy overwrite');
    await page.evaluate(()=>{location.hash='#cash';});
    await page.locator('#workingDateInput').fill('2026-09-04');await page.locator('#workingDateInput').dispatchEvent('change');
    await page.locator('#apertureAmountInput').fill('0');await resetStatus();await page.locator('#startDayBtnCash').click();await confirmed();
    const activeBeforeRestart=await page.evaluate(()=>click360GetTenantState().cashSessions.find(s=>s.status==='open').id);
    // These explicitly empty historical sessions sort before the real active
    // session. Their matching reports are fixtures, never customer repairs.
    await seed(env,async db=>{
      for(let index=0;index<101;index++){
        const id=`a-history-${String(index).padStart(3,'0')}`,reportId=`report-${id}`;
        const common={ownerUid:uid,businessId:uid,tenantKey:`owner:${uid}:business:${uid}`,storageSchemaVersion:2,recordVersion:1};
        const session={...common,id,module:'cashSessions',status:'closed',date:'2026-08-01',reportId,summaryVersion:1,
          openingAmount:0,cashBalance:0,saleCount:0,salesTotal:0,itemCount:0,taxTotal:0,incomeCash:0,expenseCash:0,
          paymentTotals:{cash:0,card:0,transfer:0,receivablePayments:0},closeCycle:1};
        const report={...common,id:reportId,module:'dailyReports',cashSessionId:id,date:session.date,status:'closed',
          openingAmount:0,declaredCash:0,theoreticalCash:0,difference:0,saleCount:0,total:0,totalItems:0,totalIva:0,
          incomeCash:0,expenseCash:0,paymentTotals:session.paymentTotals,closeCycle:1};
        for(const [moduleName,record]of [['cashSessions',session],['dailyReports',report]])
          await setDoc(doc(db,`${base}/${moduleName}/${record.id}`),
            await globalThis.CLICK360_SPARK_RECORD_CODEC.pack(record,{identity,moduleName,recordId:record.id}));
        for(const [moduleName,fields]of [['customers',{name:`Cliente sintético ${index}`,phone:'',notes:''}],
          ['auditEvents',{action:'synthetic_history',createdBy:uid,when:'2026-08-01'}]]){
          const recordId=`a-${moduleName}-${String(index).padStart(3,'0')}`;
          await setDoc(doc(db,`${base}/${moduleName}/${recordId}`),
            await globalThis.CLICK360_SPARK_RECORD_CODEC.pack({...common,...fields,id:recordId,module:moduleName},
              {identity,moduleName,recordId}));
        }
      }
    });
    const runtime=await page.evaluate(()=>({global:!!CLICK360_SPARK_OPERATIONAL_UI,hash:CLICK360_RELEASE_ASSETS['app.js'],sale:click360GetTenantState().sales.at(-1).id}));
    assert(runtime.sale,'Existing receipt ID preserved');
    const contender=await device.context.newPage();
    try{
      await contender.goto(url,{waitUntil:'domcontentloaded'});
      await contender.waitForFunction(()=>window.click360SparkBootstrapState?.phase==='BLOCKED');
      assert(await contender.evaluate(()=>click360SparkBootstrapState.reason==='SPARK_BOOTSTRAP_DEVICE_ALREADY_ACTIVE'),
        'A second tab cannot start another coordinator for the same device');
      assert(await page.evaluate(()=>click360SparkAccessGate().allowed===true),'The active tab remains authorized');
    }finally{await contender.close();}
    // Destroy the document, not IndexedDB. The next document must rebuild the
    // same operational UI automatically; no test-created repository/session.
    const durableBefore=await page.evaluate(async()=>{
      const state=click360GetTenantState();
      return {business:state.activeBusinessId,sales:state.sales.map(s=>s.operationId).sort(),
        stock:state.products.map(p=>[p.id,p.stock]).sort(),deleted:state.deletedProducts.map(p=>p.id).sort()};
    });
    await page.close();
    restarted=await device.context.newPage();device.page=restarted;
    await restarted.addInitScript(()=>{
      window.QA_RESTART_ROUTES=[];
      window.addEventListener('click360:ready',event=>{
        QA_RESTART_ROUTES.push({stage:event.detail?.stage,hash:location.hash,
          startup:window.click360StartupDiagnostic?.phase,coordinator:!!window.click360SparkCoordinator,
          reports:window.click360SparkCoordinator?.hasMore('dailyReports')});
        if(QA_RESTART_ROUTES.length>20)QA_RESTART_ROUTES.shift();
      });
    });
    await restarted.goto(url,{waitUntil:'domcontentloaded'});
    await restarted.waitForFunction(()=>{
      if(window.click360SparkBootstrapState?.phase==='BLOCKED')throw Error(window.click360SparkBootstrapState.reason);
      // Require the complete authenticated attempt, not just its data view.
      return window.click360SparkBootstrapState?.phase==='READY'&&!!window.click360SparkOperationalSession
        &&window.click360StartupDiagnostic?.phase==='READY'&&window.click360SparkAccessGate?.().allowed===true
        &&!!window.click360SparkCoordinator&&!window.click360SparkCoordinator.isBusy();
    });
    const durableAfter=await restarted.evaluate(()=>{
      const state=click360GetTenantState();
      return {business:state.activeBusinessId,sales:state.sales.map(s=>s.operationId).sort(),
        stock:state.products.map(p=>[p.id,p.stock]).sort(),deleted:state.deletedProducts.map(p=>p.id).sort()};
    });
    assert(JSON.stringify(durableAfter)===JSON.stringify(durableBefore),'Automatic cold document restart preserves sales, stock and tombstones');
    assert(await restarted.evaluate(()=>click360SparkAccessGate().allowed===true),'Actual authorization remains valid after restart');
    assert(await restarted.evaluate(id=>click360GetTenantState().cashSessions.some(s=>s.id===id&&s.status==='open'),activeBeforeRestart),
      'Exact active cash session survives outside the first hundred historical rows');
    assert(await restarted.evaluate(()=>click360SparkCoordinator.hasMore('dailyReports')),
      'Authoritative restart installs a next-page cursor for the 104 reports');
    await restarted.locator('.bottomNav [data-route="cash"]').click();
    await restarted.locator('#app h1').filter({hasText:'Caja'}).waitFor({state:'visible'});
    assert(await restarted.evaluate(()=>location.hash==='#cash'),'The real navigation control enters the cash route');
    assert(await restarted.locator('#workingDateInput').inputValue()==='2026-09-04','Historical working date survives document restart');
    const reportPage=restarted.locator('[data-spark-history="dailyReports"]');
    await reportPage.waitFor({state:'visible'});
    assert(await reportPage.count()===1,'Actual cash history exposes bounded server pagination');
    await reportPage.click();
    await restarted.waitForFunction(()=>click360SparkCoordinator.phase()==='READY'
      &&!click360SparkCoordinator.hasMore('dailyReports'));
    assert(await restarted.evaluate(id=>click360GetTenantState().dailyReports.filter(r=>r.businessId===id).length===104,uid),
      'Next server page includes all 101 synthetic historical reports and three operational closes');
    assert(await restarted.locator('[data-spark-history="dailyReports"]').count()===0,'Exhausted history cannot issue repeated page reads');
    const afterHistory=await restarted.evaluate(()=>{
      const state=click360GetTenantState();
      return {business:state.activeBusinessId,sales:state.sales.map(s=>s.operationId).sort(),
        stock:state.products.map(p=>[p.id,p.stock]).sort(),deleted:state.deletedProducts.map(p=>p.id).sort()};
    });
    assert(JSON.stringify(afterHistory)===JSON.stringify(durableAfter),'Reading history cannot change sales or stock');
    for(const [route,source,recordId]of [['crm','settings.customers','a-customers-100'],['activity','auditLogs','a-auditEvents-100']]){
      await restarted.evaluate(route=>{location.hash=`#${route}`;},route);
      const nextPage=restarted.locator(`[data-spark-history="${source}"]`);await nextPage.waitFor({state:'visible'});
      await nextPage.click();
      await restarted.waitForFunction(source=>click360SparkCoordinator.phase()==='READY'
        &&!click360SparkCoordinator.hasMore(source),source);
      assert(await restarted.evaluate(({source,recordId})=>{
        const state=click360GetTenantState(),rows=source==='auditLogs'?state.auditLogs:state.settings.customers;
        return rows.some(row=>row.id===recordId);
      },{source,recordId}),`Actual ${route} UI loads beyond row 100 without a legacy reader`);
    }
    await restarted.evaluate(()=>{location.hash='#cash';});
    await restarted.locator('#closeDayBtn').waitFor({state:'visible'});
    assert(JSON.stringify(await readCloud(env,uid))===JSON.stringify(legacyBefore),'Restart cannot write legacy');
    const secondDevice=await openSignedIn(browser,{width:1280,height:800},undefined,{beforeSignIn:seedHistoricalMirror});
    try{
      const observed=await secondDevice.page.evaluate(()=>{
        const state=click360GetTenantState();
        return {business:state.activeBusinessId,sales:state.sales.map(s=>s.operationId).sort(),
          stock:state.products.map(p=>[p.id,p.stock]).sort(),deleted:state.deletedProducts.map(p=>p.id).sort()};
      });
      assert(JSON.stringify(observed)===JSON.stringify(durableAfter),'An independent browser storage context sees the same authoritative commerce');
      assert(await secondDevice.page.evaluate(async()=>{
        const live=await CLICK360_V16_STORAGE.getSnapshot(click360TenantContext);
        const archive=await new Promise((resolve,reject)=>{
          const open=indexedDB.open('CLICK360_V16_DB');
          open.onerror=()=>reject(open.error);
          open.onsuccess=()=>{
            const db=open.result,tx=db.transaction('tenantSnapshots','readonly');
            const request=tx.objectStore('tenantSnapshots').get(`legacy-archive:${live.id}:${live.legacyArchiveHash}`);
            tx.oncomplete=()=>{db.close();resolve(request.result);};
            tx.onabort=()=>{db.close();reject(tx.error);};
          };
        });
        return archive?.hash===live.legacyArchiveHash
          &&await CLICK360_SPARK_MIGRATION.hash(archive.content)===archive.hash
          &&JSON.stringify(archive.content.record)===JSON.stringify(window.QA_OLDER_DEVICE_RECORD)
          &&archive.content.localStorageCopy.primary===localStorage.getItem(`CLICK360:V16:STATE:${live.id}`);
      }),'Older device cache and raw local copy are durably preserved while modular data is active');
    }finally{await secondDevice.context.close();}
    await restarted.locator('#businessPickerTop').click();
    await restarted.locator(`[data-business-switch="${otherBusiness}"]`).click();
    await restarted.waitForFunction(id=>click360GetActiveBusinessId()===id
      &&click360SparkCoordinator.phase()==='READY',otherBusiness);
    assert(await restarted.evaluate(id=>click360SparkOperationalSession.identity.businessId===id
      &&click360GetTenantState().products.some(p=>p.id==='other-product'&&p.businessId===id&&p.stock===7),otherBusiness),
      'Actual business switch installs the right repository without losing the other business');
    await restarted.evaluate(()=>{location.hash='#cash';});
    assert(await restarted.locator('#workingDateInput').inputValue()!=='2026-09-04','Working date cannot leak from the other business');
    await restarted.locator('#businessPickerTop').click();await restarted.locator(`[data-business-switch="${uid}"]`).click();
    await restarted.waitForFunction(id=>click360GetActiveBusinessId()===id&&click360SparkCoordinator.phase()==='READY',uid);
    assert(await restarted.evaluate(({id,cancelledId})=>{
      const rows=click360GetTenantState().sales.filter(s=>s.businessId===id);
      return rows.length===5&&new Set(rows.map(s=>s.operationId)).size===5
        &&rows.filter(s=>s.status==='cancelled').length===1
        &&rows.some(s=>s.id===cancelledId&&s.status==='cancelled');
    },{id:uid,cancelledId:cancellationSale.id}),
      'Returning recovers four live sales and the unique preserved cancelled sale');
    assert((await record('operationLedger',compensationId)).kind==='sale_cancel',
      'Business switching preserves the authoritative single cancellation ledger');
    assert(await restarted.locator('#workingDateInput').inputValue()==='2026-09-04','Returning restores this business own historical date');
    assert(JSON.stringify(await readCloud(env,uid))===JSON.stringify(legacyBefore),'Both business switches leave the shared legacy document intact');
    results.push({browser:label,source:'served-built-PWA+Web-SDK+Auth/Firestore-emulators',deviceReadonlyHealthUI:true,productCreate:true,productEdit:true,productDeletePreservesHistory:true,compoundProductAndStock:true,inventoryAdjust:true,cashOpeningZero:true,cashClose:true,lostCloseResponseRecovered:true,authoritativeReport:true,sale:true,historicalSaleAndClose:true,initialLayaway:true,pendingPaymentSale:true,subsequentReceipts:true,cashMovement:true,stockOnce:true,legacyUnchanged:true,
      automaticAuthBootstrap:true,automaticColdRestart:true,secondDeviceAuthoritativeRead:true,twoBusinessRepositorySwitch:true,
      duplicateTabCoordinatorDenied:true,
      exactActiveCashBeyondHistoryPage:true,
      durableWorkingDatePerBusiness:true,
      cashHistoryServerPagination:true,
      customerAndActivityServerPagination:true,
      reopenCreatesExactNewSession:true,
      durableProjection:true,serviceWorkerControlled:workerProof.controlled,serviceWorkerMatchesBuild:workerProof.sameRelease,
      appFirestoreTransport:'long_polling',customerCreateAndEdit:true,customerDeletePreservesHistory:true,
      quickLabelPrintFromModularInventory:true,fullOperationalUI:false,migration:false,physicalAcceptance:false,productionWrites:0});
    assert(device.pageErrors.length===0,JSON.stringify({pageErrors:device.pageErrors}));
    }
    // Publish the business-only mode proof with the OWNER WEB SDK/Rules, not
    // disabled Rules. A worker must never read the private owner root proof.
    await restarted.evaluate(async({ownerUid,businessId})=>{
      const proof=(await click360Db.doc(`businesses/${ownerUid}/metadata/storage`).get({source:'server'})).data();
      const account=(await click360Db.doc(`accountAccess/${ownerUid}`).get({source:'server'})).data();
      const flat={id:'storage',ownerUid,businessId,tenantKey:`owner:${ownerUid}:business:${businessId}`,
        storageSchemaVersion:2,module:'metadata',recordVersion:1,storageMode:'modular',phase:'MODULAR',semanticEquality:'PASS',
        sourceHash:proof.sourceHash,reconstructedHash:proof.reconstructedHash,
        accountPlan:account.plan,manualLimitOverrides:account.manualLimitOverrides||{}};
      const raw=await CLICK360_SPARK_RECORD_CODEC.pack(flat,{identity:{ownerUid,businessId},moduleName:'metadata',recordId:'storage'});
      await click360Db.doc(`businesses/${ownerUid}/businessUnits/${businessId}/storage/v2/metadata/storage`).set(raw);
    },{ownerUid:uid,businessId:uid});
    if(process.env.CLICK360_SPARK_UI_WORKER_ONLY!=='1'){
      await restarted.waitForFunction(()=>!click360SparkOperationalSession.isBusy()&&!click360SparkCoordinator.isBusy()
        &&click360DebugCriticalActionGate().size===0);
      await restarted.evaluate(()=>{location.hash='#cash';});await restarted.locator('#closeDayBtn').click();
      await restarted.locator('#efectivoFisico').fill('0');
      await restarted.evaluate(()=>{window.FINAL_OWNER_CLOSE=null;window.addEventListener('click360-spark-operation-status',e=>window.FINAL_OWNER_CLOSE=e.detail);});
      await restarted.locator('#closeDaySubmitBtn').click();await restarted.waitForFunction(()=>window.FINAL_OWNER_CLOSE?.status==='CONFIRMED');
      assert(!(await restarted.evaluate(()=>click360GetTenantState().cashSessions.some(s=>s.status==='open'))),'Owner leaves no orphan open session before the worker journey');
    }
    await device.context.close();device=null;console.log(`PASS served Spark UI ${label}`);
    const workerPermissions={products:{read:true,create:true,update:true},sales:{read:true,create:true},
      cashSessions:{read:true,create:true,close:true},movements:{read:true,create:true},customers:{read:true,create:true,update:true},
      settings:{read:true},layaways:{read:true,payment:true}};
    await seed(env,async db=>{
      await setDoc(doc(db,`businesses/${uid}/featureFlags/workers`),{enabled:true});
      await setDoc(doc(db,`businesses/${uid}/businessUnits/${uid}/members/${workerUid}`),{
        uid:workerUid,ownerUid:uid,businessId:uid,tenantKey:`owner:${uid}:business:${uid}`,boundarySchemaVersion:1,
        status:'active',role:'cashier',permissions:workerPermissions});
      await setDoc(doc(db,`approvedUsers/${workerUid}`),{uid:workerUid,ownerId:uid,businessUnitId:uid,role:'cashier',
        approved:true,status:'active',email:workerEmail,name:'Trabajador sintético',permissions:workerPermissions});
      await setDoc(doc(db,`workerAccessRequests/${uid}_${workerUid}`),{ownerId:uid,uid:workerUid,businessUnitId:uid,status:'approved'});
    });
    device=await openSignedIn(browser,{width:390,height:844},workerEmail);
    let wp=device.page;
    const workerLifecycle=device.workerLifecycle=[];
    let workerStage='worker_started';
    const mark=stage=>{workerStage=stage;workerLifecycle.push({at:Date.now(),stage});};
    const observeWorkerPage=p=>{
      p.on('crash',()=>workerLifecycle.push({at:Date.now(),stage:workerStage,event:'page_crash'}));
      p.on('close',()=>workerLifecycle.push({at:Date.now(),stage:workerStage,event:'page_close'}));
    };
    await retainLegacyConflict(wp);
    observeWorkerPage(wp);
    device.context.on('close',()=>workerLifecycle.push({at:Date.now(),stage:workerStage,event:'context_close'}));
    browser.on('disconnected',()=>workerLifecycle.push({at:Date.now(),stage:workerStage,event:'browser_disconnected'}));
    await wp.evaluate(()=>{
      window.SPARK_WORKER_STATUS=null;
      window.addEventListener('click360-spark-operation-status',e=>{window.SPARK_WORKER_STATUS=e.detail;});
    });
    assert(await wp.evaluate(({ownerUid,actorUid})=>click360SparkOperationalSession.identity.ownerUid===ownerUid
      &&click360User.uid===actorUid&&click360GetTenantState().businesses.length===1,{ownerUid:uid,actorUid:workerUid}),
      'Actual worker login installs only the authorized business and actor');
    const denial=await wp.evaluate(async({ownerUid,otherBusiness})=>{
      const denied=async path=>{try{await click360Db.doc(path).get({source:'server'});return false;}catch(e){return e.code==='permission-denied';}};
      return {root:await denied(`businesses/${ownerUid}/metadata/storage`),
        foreignBusiness:await denied(`businesses/${ownerUid}/businessUnits/${otherBusiness}/storage/v2/products/other-product`)};
    },{ownerUid:uid,otherBusiness});
    assert(denial.root&&denial.foreignBusiness,'Worker cannot read owner-wide proof or another business');
    assert(await wp.evaluate(()=>click360User.access.plan==='founder_legacy'
      &&CLICK360_TENANT_QUOTA.planEntitlements(CLICK360_V16_DOMAIN,click360User.access.plan,click360User.manualLimitOverrides).limits.productsActive===2000),
      'Worker inherits the owner contract; a historical override 600 does not become Basic 150');
    await wp.locator('#newProduct').click();await wp.locator('#pCode').fill('WORKER-NEW');await wp.locator('#pName').fill('Producto de trabajador');
    await wp.locator('#pQty').fill('3');await wp.locator('#pCost').fill('1');await wp.locator('#pPrice').fill('5');await wp.locator('#pCardPrice').fill('5');
    await wp.locator('#productForm button[type="submit"]').click();await wp.waitForFunction(()=>window.SPARK_WORKER_STATUS?.status==='CONFIRMED');
    const workerProduct=await wp.evaluate(()=>click360GetTenantState().products.find(p=>p.code==='WORKER-NEW'));
    assert((await record('products',workerProduct.id)).stock===3,'Worker product creates one opening inventory record');
    await wp.locator('#productSearch').fill('WORKER-NEW');await wp.locator(`[data-edit="${workerProduct.id}"]`).click();
    await wp.locator('#pQty').fill('4');await wp.evaluate(()=>{window.SPARK_WORKER_STATUS=null;});await wp.locator('#productForm button[type="submit"]').click();
    await wp.waitForFunction(()=>window.SPARK_WORKER_STATUS?.status==='CONFIRMED');
    assert((await record('products',workerProduct.id)).stock===4,'Worker adjustment adds exactly one stock unit');
    await wp.evaluate(()=>{location.hash='#crm';});await wp.locator('#newCustomerBtn').click();
    await wp.locator('#customerName').fill('Cliente de trabajador');await wp.evaluate(()=>{window.SPARK_WORKER_STATUS=null;});
    await wp.locator('#customerForm button[type="submit"]').click();await wp.waitForFunction(()=>window.SPARK_WORKER_STATUS?.status==='CONFIRMED');
    const workerCustomer=await wp.evaluate(()=>click360GetTenantState().settings.customers.find(c=>c.name==='Cliente de trabajador'));
    assert((await record('customers',workerCustomer.id)).createdBy===workerUid,'Worker customer persists with actor identity');
    assert(await wp.evaluate(()=>click360SparkMutationGate({kind:'product_delete'}).allowed===false),'Worker UI refuses a missing delete permission');
    const deniedDelete=await wp.evaluate(async({ownerUid,productId})=>{
      try{await click360Db.doc(`businesses/${ownerUid}/businessUnits/${ownerUid}/storage/v2/products/${productId}`).delete();return false;}
      catch(e){return e.code==='permission-denied';}
    },{ownerUid:uid,productId:workerProduct.id});
    assert(deniedDelete&&(await record('products',workerProduct.id)).stock===4,'Client Rules reject deletion without altering inventory');
    await wp.waitForFunction(()=>!click360SparkOperationalSession.isBusy()&&!click360SparkCoordinator.isBusy()
      &&click360DebugCriticalActionGate().size===0);
    await wp.evaluate(()=>{location.hash='#cash';});
    // The owner's journey already closed today's session. Do not reopen it
    // as a worker or mistake that legitimate restriction for a boot failure.
    await wp.locator('#workingDateInput').fill('2026-09-05');await wp.locator('#workingDateInput').dispatchEvent('change');
    await wp.locator('#apertureAmountInput').fill('0');
    await wp.evaluate(()=>{window.SPARK_WORKER_STATUS=null;});
    await wp.locator('#startDayBtnCash').click();
    await wp.waitForFunction(()=>window.SPARK_WORKER_STATUS?.status==='CONFIRMED');
    const ws=await wp.evaluate(()=>click360GetTenantState().cashSessions.find(s=>s.status==='open'));
    assert((await record('cashSessions',ws.id)).createdBy===workerUid,'Worker opens exact session through actual UI and Rules');
    await wp.evaluate(()=>{location.hash='#sell';});await wp.locator('#manualCode').fill('WORKER-NEW');await wp.locator('#addCode').click();
    await wp.locator('#payMethod').selectOption('Transferencia');await wp.evaluate(()=>{window.SPARK_WORKER_STATUS=null;});await wp.locator('#chargeBtn').click();
    await wp.waitForFunction(()=>window.SPARK_WORKER_STATUS?.status==='CONFIRMED');
    const workerSale=await wp.evaluate(()=>click360GetTenantState().sales.at(-1));
    assert((await record('sales',workerSale.operationId)).createdBy===workerUid,'Worker sale confirmed by server with original actor');
    assert((await record('products',workerProduct.id)).stock===3&&(await record('movements',workerSale.operationId)).amount===5,
      'Worker sale consumes exactly one unit of the active product and one exact receipt');
    await wp.waitForFunction(()=>!click360SparkOperationalSession.isBusy()&&!click360SparkCoordinator.isBusy()
      &&click360DebugCriticalActionGate().size===0);
    // Reload the served application with its original native databases intact.
    // Auth, mode and member permissions must install the worker writer again,
    // without adopting an owner journal or replaying the confirmed sale.
    await wp.reload();
    await wp.waitForFunction(()=>!!window.click360SparkOperationalSession&&!!window.click360SparkCoordinator
      &&!click360SparkCoordinator.isBusy());
    assert(await wp.evaluate(({actorUid,sessionId,operationId,productId})=>click360User.uid===actorUid
      &&click360GetTenantState().businesses.length===1
      &&click360GetTenantState().cashSessions.some(s=>s.id===sessionId&&s.status==='open')
      &&click360GetTenantState().sales.filter(s=>s.operationId===operationId).length===1
      &&click360GetTenantState().products.find(p=>p.id===productId)?.stock===3,
      {actorUid:workerUid,sessionId:ws.id,operationId:workerSale.operationId,productId:workerProduct.id}),
      'Worker native bootstrap restores the exact session, sale and stock after reload');
    mark('first_offline');await device.context.setOffline(true);
    await wp.waitForFunction(()=>navigator.onLine===false);
    assert(await wp.evaluate(()=>!!click360SparkOperationalSession),'Temporary disconnection does not delete the authenticated worker journal');
    // Idle can still be the PRE-online state: arm a fresh event before
    // reconnect, then require its actual server recovery to finish. Do not
    // immediately interrupt that flight with the next offline transition.
    await wp.evaluate(()=>{
      window.WORKER_RECONNECT_PROOF=false;
      window.addEventListener('click360-spark-view-ready',()=>{window.WORKER_RECONNECT_PROOF=true;},{once:true});
    });
    mark('reconnecting');
    await device.context.setOffline(false);
    await wp.waitForFunction(()=>window.WORKER_RECONNECT_PROOF===true
      &&click360SparkBootstrapState?.phase==='READY'&&!!window.click360SparkCoordinator&&!click360SparkCoordinator.isBusy());
    mark('fresh_reconnect_complete');
    const workerHealth=await wp.evaluate(()=>click360SparkOperationalSession.health());
    assert(workerHealth.pendingCount+workerHealth.unknownCount+workerHealth.projectionPendingCount===0,
      'Worker reload and reconnect leave no unconfirmed journal or projection');
    assert((await record('products',workerProduct.id)).stock===3
      &&(await record('sales',workerSale.operationId)).createdBy===workerUid,
      'Worker reconnect preserves one confirmed operation and its exact stock');
    mark('second_offline');await device.context.setOffline(true);
    await wp.waitForFunction(()=>navigator.onLine===false);
    await wp.evaluate(()=>{
      location.hash='#sell';
      window.addEventListener('click360-spark-operation-status',e=>{window.SPARK_WORKER_STATUS=e.detail;});
    });
    const offlineIds=[];
    for(let i=0;i<2;i++){
      mark(`offline_sale_${i+1}`);
      await wp.locator('#manualCode').fill('WORKER-NEW');await wp.locator('#addCode').click();
      await wp.locator('#payMethod').selectOption('Transferencia');await wp.evaluate(()=>{window.SPARK_WORKER_STATUS=null;});
      await wp.locator('#chargeBtn').click();await wp.locator('#doneSaleBtn').waitFor({state:'visible'});
      offlineIds.push(await wp.evaluate(()=>click360GetTenantState().sales.at(-1).operationId));
      assert(await wp.evaluate(()=>window.SPARK_WORKER_STATUS?.status==='PENDING'),
        'A known offline sale remains pending, never falsely cloud-confirmed');
      await wp.locator('#doneSaleBtn').click();
    }
    const pendingWorker=await wp.evaluate(()=>click360SparkOperationalSession.health());
    assert(pendingWorker.pendingCount===2&&pendingWorker.unknownCount===0,'Both actual offline UI commands are durable');
    assert(await wp.evaluate(id=>click360GetTenantState().products.find(p=>p.id===id).stock===1,workerProduct.id),
      'Optimistic projection retains both offline stock deductions');
    assert((await record('products',workerProduct.id)).stock===3,'Offline candidates do not pretend to have changed server stock');
    mark('intentional_document_close');await wp.close();
    await device.context.setOffline(false);
    wp=await device.context.newPage();device.page=wp;
    observeWorkerPage(wp);mark('cold_online_recovery');
    await wp.goto(url,{waitUntil:'domcontentloaded'});
    await wp.waitForFunction(()=>{
      if(window.click360SparkBootstrapState?.phase==='BLOCKED')throw Error(click360SparkBootstrapState.reason);
      return window.click360SparkBootstrapState?.phase==='READY'&&!!window.click360SparkOperationalSession;
    });
    const replayedWorker=await wp.evaluate(()=>click360SparkOperationalSession.health());
    assert(replayedWorker.pendingCount+replayedWorker.unknownCount+replayedWorker.projectionPendingCount===0,
      'Cold document recovery drains the whole actor queue and durable projections');
    for(const id of offlineIds){
      assert((await record('sales',id)).createdBy===workerUid&&(await record('movements',id)).amount===5,
        'Each offline sale becomes one server sale and one exact payment movement');
      assert(await wp.evaluate(id=>click360GetTenantState().sales.filter(s=>s.operationId===id).length===1,id),
        'Server projection preserves the operation once in the actual UI');
    }
    assert((await record('products',workerProduct.id)).stock===1&&(await record('cashSessions',ws.id)).saleCount===3,
      'Restart replay applies the two stock deltas and cash counters exactly once');
    const nativeBefore=await wp.evaluate(()=>CLICK360_V16_STORAGE.getSnapshot(click360TenantContext));
    await seed(env,async db=>{await setDoc(doc(db,`businesses/${uid}/businessUnits/${uid}/members/${workerUid}`),{
      uid:workerUid,ownerUid:uid,businessId:uid,tenantKey:`owner:${uid}:business:${uid}`,boundarySchemaVersion:1,
      status:'revoked',role:'cashier',permissions:workerPermissions});});
    await wp.waitForFunction(()=>!click360User&& !click360SparkOperationalSession);
    assert(nativeBefore?.snapshot?.sales?.some(s=>s.operationId===workerSale.operationId),'Confirmed worker sale is durable before revocation');
    assert(JSON.stringify(await readCloud(env,uid))===JSON.stringify(legacyBefore),'Worker does not write the legacy monolith');
    if(process.env.CLICK360_SPARK_UI_WORKER_ONLY==='1')results.push({browser:label,workerFocusedDiagnostic:true,fullOperationalUI:false,migration:false,productionWrites:0});
    results.at(-1).workerNativeBootstrap=true;results.at(-1).workerCashAndSale=true;
    results.at(-1).workerBusinessIsolation=true;results.at(-1).workerRevocation=true;
    results.at(-1).workerProductAndInventory=true;results.at(-1).workerCustomer=true;results.at(-1).workerFounderFloor=true;
    results.at(-1).workerReloadRecovery=true;results.at(-1).workerReconnect=true;
    results.at(-1).workerTwoOfflineSalesColdRecovery=true;
    await device.context.close();device=null;console.log(`PASS served Spark worker ${label}`);
  }
  const budgetFailure=failureReason(readFileSync(path.join(path.dirname(config),'firestore-debug.log'),'utf8'));
  assert(!budgetFailure,budgetFailure);
  const text=JSON.stringify({status:'PASS',sourceCommitSha:process.env.CLICK360_QA_SOURCE_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    sourceDirty:!!execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'}).trim(),rulesBudgetErrors:0,results},null,2);
  writeFileSync(path.join(output,'results.json'),text);writeFileSync(path.join(output,`results-${Date.now()}.json`),text);console.log(text);
}catch(error){
  if(device?.page)console.log(JSON.stringify({view:await device.page.evaluate(()=>({hash:location.hash,
    ready:window.click360StartupDiagnostic,coordinator:window.click360SparkCoordinator?.phase(),
    busy:window.click360SparkCoordinator?.isBusy(),moreReports:window.click360SparkCoordinator?.hasMore('dailyReports'),
    routes:window.QA_RESTART_ROUTES,
    reportCount:window.click360GetTenantState?.()?.dailyReports?.length,
    focus:document.activeElement?.id,heading:document.querySelector('#app h1,#app h2')?.textContent,
    reportButtons:document.querySelectorAll('[data-spark-history="dailyReports"]').length,
    appText:document.querySelector('#app')?.innerText?.slice(-2500)})).catch(()=>null)}));
  if(device?.page)await device.page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
  if(device?.page)console.log(JSON.stringify(await device.page.evaluate(()=>({status:window.SPARK_UI_STATUS,toast:document.querySelector('#toast')?.textContent,
    commit:window.SPARK_UI_COMMIT,lastFailure:window.click360LastSaveFailure,gate:window.click360WriteGate?.(),
    bootstrap:window.click360SparkBootstrapState,accessGate:window.click360SparkAccessGate?.(),
    gateText:document.querySelector('#click360-auth-gate')?.textContent,
    cashCount:click360GetTenantState()?.cashSessions?.length})).catch(()=>null)));
  if(device)console.log(JSON.stringify({pageErrors:device.pageErrors,workerLifecycle:device.workerLifecycle||[],ownerLifecycle:device.lifecycle||[]}));
  throw error;
}finally{
  try{await device?.context.close();for(const browser of browsers)await browser.close();await env?.cleanup();}
  finally{
    await Promise.all([stopOwnedProcessTree(server),stopOwnedProcessTree(emulators)]);
    await new Promise(resolve=>log.end(resolve));
    await assertPortsAvailable([port,firestorePort,authPort,authPort+10,authPort+20,authPort+30]);
  }
}
