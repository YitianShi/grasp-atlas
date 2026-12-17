const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const C=require('../dist/core.js'),M=require('../dist/collection.js'),I=require('../dist/i18n.js');
const local=require('./local-library.cjs');
const read=p=>JSON.parse(fs.readFileSync(__dirname+'/'+p,'utf8'));
const audit=read('../curation/ral-update-2026-12-17.json');
const cat=read('../../Grasp_Atlas_Downloader/Grasp_Atlas_Downloader/catalogue.json');
const ctx={window:{},URL,document:{currentScript:{src:'file:///C:/atlas/library.js'}}};
vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/data.js','utf8'),ctx);
const D=ctx.window.GRASP_DATA,managed=M.catalogueRows(cat),before=managed.slice(0,audit.baselineManagedRecords);
assert.equal(JSON.stringify(D),JSON.stringify(cat));
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Every pre-existing record, including the previous six additions, stays byte-for-byte identical as JSON.
assert.equal(before.length,716);
assert.equal(hash(before.map(p=>[p.catalogueId,p.conference,p.year,p.title])),audit.baselineIdentitySHA256);
assert.equal(hash(before),audit.baselineRecordsSHA256);
assert.deepEqual(managed.slice(716),audit.included);
assert.deepEqual(managed.slice(716).map(p=>p.catalogueId),[786]);
assert.equal(cat.nextCatalogueId,787);
const allIds=[...managed.map(p=>p.catalogueId),...(local.readOptional('GraspAtlas_Library/excluded_records.json')?.records||[]).map(p=>p.id)];
assert.equal(new Set(allIds).size,allIds.length);assert.ok(cat.nextCatalogueId>Math.max(...allIds));
assert.equal(new Set(managed.filter(p=>p.doi).map(p=>p.doi.toLowerCase())).size,managed.filter(p=>p.doi).length);
assert.deepEqual(cat.appendedUpdates.at(-1).catalogueIds,[786]);
assert.equal(cat.appendedUpdates.at(-1).sourceAudit,'ral-update-2026-12-17.json');

// The overlapping date window catches a registration after the previous run on December 14.
assert.equal(audit.fromDate,'2026-12-14');assert.equal(audit.throughDate,'2026-12-17');
assert.equal(audit.previousFetchedAt,'2026-12-14T13:51:08Z');
assert.deepEqual(audit.recordsRetrieved,{total:441,byFilter:{created:52,updated:129,issue:376},titleScreenCandidates:89,outsideTitleScreen:352});
assert.equal(audit.decisions.length,89);assert.equal(new Set(audit.decisions.map(d=>d.doi)).size,89);
assert.deepEqual(audit.summary.decisions,{previously_screened:61,included:1,excluded:15,already_represented:12});
assert.deepEqual(audit.summary.byVenue,{'RA-L':1});
for(const source of audit.sources)assert.ok(source.startsWith('https://api.crossref.org/journals/2377-3766/works?'));
for(const d of audit.decisions){
 assert.equal(d.venue,'RA-L');assert.ok(d.reason.length>=15,d.title);
 assert.equal(d.publisherMetadata.checkedAt,audit.asOf);assert.ok(d.publisherMetadata.source.endsWith(d.doi));
 if(d.decision==='excluded')assert.ok(D.screening.some(s=>s[0]==='排除'&&s[3]===d.title&&s[4]===d.reason),d.title);
 if(d.decision==='already_represented'){
  assert.equal(managed.find(p=>p.catalogueId===d.catalogueId).doi.toLowerCase(),d.doi);
  if(d.metadataChange!=='none')assert.equal(d.metadataChange.applied,false);
 }
}
assert.deepEqual([...audit.summary.issueAssignmentsRecorded].sort(),[780,781,782,783]);

// The new record is searchable through its sourced abstract and appears in both relevant topic filters.
const p=C.enrich(audit.included)[0];
assert.equal(p.title,'3D Grasp Transfer: Surface-Aware 6-DoF Grasp Detection With Sparse Window Attention');
assert.equal(p.conference,'RA-L');assert.equal(p.year,2026);assert.equal(p.status,'Early Access');
assert.equal(p.journalMetadata.recordCreatedAt,'2026-12-14T20:09:01Z');
assert.ok(p.journalMetadata.recordCreatedAt>audit.previousFetchedAt);
assert.equal(p.abstractSource,'https://openalex.org/W7251696351');assert.equal(p.verificationLevel,'abstract');
assert.equal(p.abstractKind,'indexed');assert.ok(p.abstract.length>1000);
assert.deepEqual(p.topics,['pose','perception']);
assert.ok(!/whole.body|garment|cloth|in.hand|tactile|surgical|underwater|bimanual|suction|vacuum|deformable|soft/i.test(p.title));
assert.deepEqual(p.resources.code,[]);assert.deepEqual(p.resources.engines,[]);assert.deepEqual(p.resources.datasets,[]);
const cjk=/[\u3400-\u9fff]/;
for(const value of [p.type,p.status,p.linkLabel,p.resources.codeNote,p.resources.engineNote,p.resources.datasetNote])assert.ok(!cjk.test(I.translateText(value,'en')),value);
const abstracts=read('../curation/abstracts.json');
assert.equal(abstracts.rows.find(r=>r.catalogueId===786).abstractSource,p.abstractSource);
assert.equal(abstracts.coverage.total,abstracts.rows.length);
const enriched=C.enrich(managed),options={query:'sparse surface voxels',tier:'all',conferences:C.conferences,years:C.years};
assert.deepEqual(C.filter(enriched,options).map(p=>p.catalogueId),[786]);

// Counts, default visibility, local download ordering and the embedded offline bundle agree.
const collection=M.create(enriched,null,M.collectionOptions(D,enriched)),counts=C.counts(collection.visible());
assert.deepEqual([counts.total,counts.direct,counts.related,collection.deleted().length],[530,526,4,187]);
assert.deepEqual(cat.collectionCoverage,{asOf:'2026-12-17',total:717,visible:530,deleted:187,direct:526,related:4});
assert.deepEqual(cat.ralRefreshCoverage,audit.summary);assert.equal(D.asOf,audit.asOf);
assert.ok(!M.defaultDeletedIds(D).has(786));
const state=local.readOptional('GraspAtlas_Library/download_state.json');
if(state)assert.deepEqual(state.map(p=>p.id),managed.map(p=>p.catalogueId));
local.load(ctx,managed);assert.equal(ctx.window.GRASP_LIBRARY.total,managed.length);
assert.equal(ctx.window.GRASP_LIBRARY.rows['786'].title,p.title);
const page=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
for(const [attr,n] of [['data-collection-count="total"',530],['data-collection-count="direct"',526],['data-collection-count="related"',4],['data-deleted-count',187]])
 for(const match of page.matchAll(new RegExp(attr+'>(\\d+)','g')))assert.equal(Number(match[1]),n,attr);
assert.match(page,/数据截至 2026-12-17/);
const offline=fs.readFileSync(__dirname+'/../../index.html','utf8');
assert.ok(offline.replace(/\r\n/g,'\n').includes(fs.readFileSync(__dirname+'/../dist/data.js','utf8').replace(/\r\n/g,'\n').trim()));
console.log('PASS: RA-L refreshed through 2026-12-17 with stable history, overlapping dates, traceable screening and consistent offline/local-library data');
