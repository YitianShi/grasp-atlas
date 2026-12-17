const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const C=require('../dist/core.js'),M=require('../dist/collection.js'),I=require('../dist/i18n.js');
const local=require('./local-library.cjs');
const read=p=>JSON.parse(fs.readFileSync(__dirname+'/'+p,'utf8'));
const audit=read('../curation/journal-update-2026-12-14.json');
const cat=read('../../Grasp_Atlas_Downloader/Grasp_Atlas_Downloader/catalogue.json');
const ctx={window:{},URL,document:{currentScript:{src:'file:///C:/atlas/library.js'}}};
vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/data.js','utf8'),ctx);
const D=ctx.window.GRASP_DATA;assert.equal(JSON.stringify(D),JSON.stringify(cat));
local.load(ctx,M.catalogueRows(D));vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/library-ui.js','utf8'),ctx);
const L=ctx.window.GRASP_LIBRARY,ids=Array.from({length:6},(_,i)=>780+i);

// Window and provenance.
assert.equal(audit.fromDate,'2026-11-12');assert.equal(audit.throughDate,'2026-12-14');assert.ok(D.asOf>=audit.throughDate);
assert.deepEqual(audit.summary.byVenue,{'RA-L':4,'T-ASE':2});
assert.deepEqual(audit.summary.decisions,{excluded:76,previously_screened:25,already_represented:9,included:6});
assert.equal(audit.decisions.length,116);assert.equal(audit.recordsRetrieved.total,634);
assert.ok(audit.sources.every(u=>u.startsWith('https://api.crossref.org/journals/')));

// Existing records keep their order and identity; new records are appended after the review bin.
const before=[...D.rows,...D.reviewBin.rows];
assert.equal(before.length,audit.baselineManagedRecords);assert.equal(before.length,710);
assert.equal(crypto.createHash('sha256').update(JSON.stringify(before.map(p=>[p.catalogueId,p.conference,p.year,p.title]))).digest('hex'),audit.baselineIdentitySHA256);
const managed=M.catalogueRows(D);
assert.deepEqual(managed.slice(0,710),before);assert.deepEqual(managed.slice(710,716).map(p=>p.catalogueId),ids);
const additions=cat.appendedRows.filter(p=>ids.includes(p.catalogueId));
assert.deepEqual(additions,audit.included);
assert.deepEqual(cat.appendedUpdates.filter(u=>u.batchId===audit.batchId).map(u=>[u.batchId,u.sourceAudit,u.catalogueIds]),[[audit.batchId,'journal-update-2026-12-14.json',ids]]);
const archived=local.readOptional('GraspAtlas_Library/excluded_records.json')?.records||[];
const everyId=[...managed.map(p=>p.catalogueId),...archived.map(p=>p.id)];
assert.equal(new Set(everyId).size,everyId.length);assert.ok(D.nextCatalogueId>=786);assert.ok(D.nextCatalogueId>Math.max(...everyId));

// Each addition is a grasp-primary journal record with verified metadata and a sourced abstract.
const dois=managed.filter(p=>p.doi).map(p=>p.doi.toLowerCase());assert.equal(new Set(dois).size,dois.length);
const rows=C.enrich(additions),cjk=/[\u3400-\u9fff]/;
for(const p of rows){
 assert.ok(['RA-L','T-ASE','T-RO'].includes(p.conference));assert.equal(p.year,2026);assert.equal(p.tier,'直接');
 assert.ok(!/whole.body|garment|cloth|in.hand|tactile|surgical|underwater|bimanual|suction|vacuum|deformable|soft/i.test(p.title));
 assert.equal(p.journalMetadata.checkedAt,'2026-12-14');assert.ok(p.journalMetadata.source.endsWith(p.doi));
 const created=p.journalMetadata.recordCreatedAt.slice(0,10);assert.ok(created>='2026-11-12'&&created<='2026-12-14');
 assert.equal(p.status,'Early Access');assert.match(p.url,/^https:\/\/ieeexplore\.ieee\.org\/document\/\d+\/$/);
 assert.ok(p.abstract.length>400);assert.equal(p.abstractStatus,'available');assert.equal(p.verificationLevel,'abstract');
 if(p.abstractKind==='preprint'){assert.match(p.abstractSource,/^https:\/\/arxiv\.org\/abs\/\d{4}\.\d{5}v\d+$/);assert.equal(p.preprintUrl,p.abstractSource);}
 else{assert.equal(p.abstractKind,'indexed');assert.match(p.abstractSource,/^https:\/\/openalex\.org\/W\d+$/);}
 assert.ok(p.resources.sources.includes(p.journalMetadata.source));assert.ok(p.topics.length>=2);
 for(const value of [p.type,p.status,p.linkLabel,p.note,p.resources.codeNote,p.resources.engineNote,p.resources.datasetNote])assert.ok(!cjk.test(I.translateText(value,'en')),value);
 const decision=audit.decisions.find(d=>d.doi===p.doi);assert.equal(decision.decision,'included');assert.equal(decision.catalogueId,p.catalogueId);
 const abstractRecord=read('../curation/abstracts.json').rows.find(r=>r.catalogueId===p.catalogueId);assert.equal(abstractRecord.abstractSource,p.abstractSource);
}
assert.deepEqual(rows.map(p=>p.abstractKind),['preprint','preprint','indexed','indexed','indexed','indexed']);
assert.equal(C.filter(C.enrich(managed),{query:'MANGO-Grasp 8.24 percentage',tier:'all',conferences:C.conferences,years:C.years}).length,1);

// Decisions: every excluded candidate is visible on the screening page; earlier pending entries are resolved.
for(const d of audit.decisions){
 assert.ok(d.reason.length>=15,d.title);assert.ok(d.publisherMetadata.source.endsWith(d.doi));
 if(d.decision==='excluded')assert.ok(D.screening.some(s=>s[0]==='排除'&&s[3]===d.title),d.title);
 if(d.previousDecision==='pending')assert.ok(!D.screening.some(s=>s[0]==='待核对'&&s[3]===d.title),d.title);
 if(d.decision==='already_represented'){const p=managed.find(r=>r.catalogueId===d.catalogueId);assert.equal(p.doi.toLowerCase(),d.doi);assert.equal(d.metadataChange==='none'||d.metadataChange.applied,d.metadataChange==='none'?true:false);}
}
assert.equal(audit.decisions.filter(d=>d.previousDecision).length-audit.summary.decisions.previously_screened,20);
for(const s of D.screening)assert.ok(!cjk.test(I.translateText(s[4],'en')),s[4]);

// Default collection: new papers are visible; deletion batches are unchanged.
const historicalManaged=managed.slice(0,716);
const collection=M.create(C.enrich(historicalManaged),null,M.collectionOptions(D,C.enrich(historicalManaged)));
const counts=C.counts(collection.visible());
assert.deepEqual([counts.total,counts.direct,counts.related,collection.deleted().length],[529,525,4,187]);
assert.deepEqual(audit.summary.collection,{asOf:'2026-12-14',total:716,visible:529,deleted:187,direct:525,related:4});
assert.ok(ids.every(id=>!M.defaultDeletedIds(D).has(id)));
const page=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
for(const [attr,n] of [['data-collection-count="total"',cat.collectionCoverage.visible],['data-collection-count="direct"',cat.collectionCoverage.direct],['data-collection-count="related"',cat.collectionCoverage.related],['data-deleted-count',cat.collectionCoverage.deleted]])
 for(const m of page.matchAll(new RegExp(attr+'>(\\d+)','g')))assert.equal(Number(m[1]),n,attr);

// Local download state and library manifest stay aligned with the appended catalogue order.
const state=local.readOptional('GraspAtlas_Library/download_state.json');
if(state){assert.deepEqual(state.slice(0,710).map(p=>p.id),before.map(p=>p.catalogueId));assert.deepEqual(state.slice(710,716).map(p=>p.id),ids);}
assert.equal(L.total,managed.length);
for(const p of rows)if(L.rows[String(p.catalogueId)])assert.equal(ctx.window.GraspLibrary.entry(p).title,p.title);
console.log('PASS: 2026-12-14 journal update appended after the review bin with sourced grasp-primary records and resolved screening');
