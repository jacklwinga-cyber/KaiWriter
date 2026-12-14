import {withTimeout} from './withTimeout';
import { getSupabase, isSupabaseConfigured } from './supabase';
import { getDocument, reportSyncStatus, type StoredDocument } from './documentStore';
import { getStorageOwner, openDb } from './idb';
import { listComments, replaceCommentsForDocument, type DocumentComment } from './commentStore';
import type { DocumentBranding } from './branding';
import type { PageLayout } from './pageLayout';
interface CloudRow {
 id: string; name: string; content: string; template_id: string | null; last_modified: number;
 branding?: DocumentBranding | null; page_layout?: PageLayout | null; deleted_at?: number | null;
 purged_at?: number | null; folder_id?: string | null; folder_name?: string | null;
 pinned?: boolean; cloud_version?: number; client_id?: string | null; client_name?: string | null;
}
function rowToDoc(row: CloudRow): StoredDocument {
 return {id:row.id,name:row.name,content:row.content,templateId:row.template_id ?? undefined,
 lastModified:row.last_modified,branding:row.branding ?? undefined,pageLayout:row.page_layout ?? undefined,
 deletedAt:row.deleted_at ?? undefined,purgedAt:row.purged_at ?? undefined,folderId:row.folder_id ?? undefined,
 pinned:row.pinned,cloudVersion:row.cloud_version ?? 0,clientId:row.client_id ?? undefined,clientName:row.client_name ?? undefined};
}
export function cloudPayload(doc: StoredDocument, folderName?: string) {
 return {id:doc.id,name:doc.name,content:doc.content,template_id:doc.templateId ?? null,
 last_modified:doc.lastModified,branding:doc.branding ?? null,page_layout:doc.pageLayout ?? null,
 deleted_at:doc.deletedAt ?? null,purged_at:doc.purgedAt ?? null,folder_id:doc.folderId ?? null,
 folder_name:folderName ?? null,pinned:doc.pinned ?? false,client_id:doc.clientId ?? null,client_name:doc.clientName ?? null};
}
async function readStore<T>(db: IDBDatabase, store: string): Promise<T[]> {
 return new Promise((resolve,reject) => {const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
async function syncOne(userId: string, doc: StoredDocument, db: IDBDatabase): Promise<void> {
 const folders = await readStore<{id:string;name:string}>(db,'folders');
 const request=getSupabase().rpc('kaiwriter_sync_document', {
  p_document:cloudPayload(doc,folders.find(f=>f.id===doc.folderId)?.name),p_base_version:doc.cloudVersion ?? 0,p_user_id:userId,
 });
 const {data,error}=await withTimeout(request,12_000,'Cloud save timed out. Your local edits are kept for retry.');
 if(error) throw new Error(error.message);
 if(!data?.document) throw new Error('Cloud did not acknowledge this document.');
 const remote=rowToDoc(data.document as CloudRow);
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(['documents','outbox','folders'],'readwrite');const store=tx.objectStore('documents');
  const r=store.get(doc.id);
  r.onsuccess=()=>{
   const current=r.result as StoredDocument|undefined;
   if(!current) return;
   if(data.conflict) {
    // Preserve local work before accepting the authoritative server revision.
    if(!current.purgedAt && current.content!==remote.content) {
     const copy={...current,id:crypto.randomUUID(),name:`${current.name} (conflict copy)`,cloudVersion:0,revision:1,deletedAt:undefined,folderId:undefined};
     store.put(copy);tx.objectStore('outbox').put({id:copy.id,revision:1});
    }
    store.put({...remote,revision:(current.revision??0)+1});tx.objectStore('outbox').delete(doc.id);
   } else {
    store.put({...current,cloudVersion:remote.cloudVersion});
    if(current.revision===doc.revision && current.lastModified===doc.lastModified) tx.objectStore('outbox').delete(doc.id);
   }
  };
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
 if(data.conflict && getStorageOwner()===`cloud:${userId}`) window.dispatchEvent(new CustomEvent('kaiwriter-conflict',{detail:{documentId:doc.id}}));
}
const running=new Map<string,Promise<void>>();
export function flushSyncQueue(userId: string): Promise<void> {
 if(running.has(userId)) return running.get(userId)!;
 const scope=`cloud:${userId}`;
 const job=(async()=>{
  if(!isSupabaseConfigured() || getStorageOwner()!==scope) return;
  const db=await openDb(scope); reportSyncStatus('syncing',scope);
  try {
   // Drain a bounded batch; the periodic retry handles more work and outages.
   for(let batch=0;batch<20 && getStorageOwner()===scope;batch++) {
    const pending=await readStore<{id:string}>(db,'outbox');
    if(!pending.length) {reportSyncStatus('synced',scope);return;}
    const docs=await readStore<StoredDocument>(db,'documents');
    for(const item of pending) {
     if(getStorageOwner()!==scope) return;
     const doc=docs.find(d=>d.id===item.id);if(doc) await syncOne(userId,doc,db);
    }
   }
  } catch(error) {
   reportSyncStatus(navigator.onLine?'sync_failed':'offline',scope);
   throw error;
  }
 })().finally(()=>running.delete(userId));
 running.set(userId,job);return job;
}
export async function pushDocumentToCloud(userId: string, doc: StoredDocument) {
 if(getStorageOwner()!==`cloud:${userId}`) throw new Error('Account changed; sync cancelled.');
 if(!isSupabaseConfigured()) throw new Error('Cloud sync is not configured.');
 await syncOne(userId,doc,await openDb(`cloud:${userId}`));
}
export async function fetchCloudDocuments(userId: string): Promise<CloudRow[]> {
 const {data,error}=await withTimeout(getSupabase().from('kaiwriter_documents').select('*').eq('user_id',userId),12_000,'Cloud documents are temporarily unavailable.');
 if(error) throw new Error(error.message);
 return data ?? [];
}
export async function mergeCloudIntoLocal(userId: string) {
 const scope=`cloud:${userId}`;
 if(getStorageOwner()!==scope || !isSupabaseConfigured()) return;
 let pushError:unknown;
 try{await flushSyncQueue(userId);}catch(error){pushError=error;}
 // A pending upload must not hide existing remote documents. Pending IDs are never overwritten below.
 const rows=await fetchCloudDocuments(userId);
 if(getStorageOwner()!==scope) return;
 const db=await openDb(scope);
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(['documents','outbox','folders'],'readwrite');const store=tx.objectStore('documents');
  for(const row of rows) {
   const r=store.get(row.id);
   r.onsuccess=()=>{
    const local=r.result as StoredDocument|undefined;
    const pending=tx.objectStore('outbox').get(row.id);
    pending.onsuccess=()=>{
     if(pending.result) return;
     if(!local || (row.cloud_version??0)>(local.cloudVersion??0)) {
      store.put({...rowToDoc(row),revision:(local?.revision??0)+1});
      if(row.folder_id && row.folder_name) tx.objectStore('folders').put({id:row.folder_id,name:row.folder_name,createdAt:Date.now(),updatedAt:Date.now()});
     }
    };
   };
  }
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
 window.dispatchEvent(new Event('kaiwriter-library-updated'));
 if(pushError)throw pushError;
}

export interface SubscriptionDetails {
  plan: 'free' | 'pro' | 'teams';
  status: string;
  currentPeriodEnd: number | null;
}

export async function fetchSubscriptionDetails(userId: string): Promise<SubscriptionDetails> {
  if (!isSupabaseConfigured()) {
    return { plan: 'free', status: 'inactive', currentPeriodEnd: null };
  }
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('kaiwriter_subscriptions')
    .select('plan, status, current_period_end')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) {
    return { plan: 'free', status: 'inactive', currentPeriodEnd: null };
  }
  const periodEnd = data.current_period_end
    ? new Date(data.current_period_end).getTime()
    : null;
  const isPaid = data.status === 'active' || data.status === 'trialing';
  return {
    plan: isPaid ? (data.plan as 'free' | 'pro' | 'teams') : 'free',
    status: data.status,
    currentPeriodEnd: periodEnd,
  };
}

export async function fetchSubscriptionPlan(userId: string): Promise<'free' | 'pro' | 'teams'> {
  const details = await fetchSubscriptionDetails(userId);
  return details.plan;
}

function rowToComment(row: {
  id: string;
  document_id: string;
  author_name: string;
  body: string;
  resolved: boolean;
  created_at: string;
  parent_id?: string | null;
  quote?: string | null;
}): DocumentComment {
  return {
    id: row.id,
    documentId: row.document_id,
    authorName: row.author_name,
    body: row.body,
    resolved: row.resolved,
    createdAt: new Date(row.created_at).getTime(),
    ...(row.parent_id ? { parentId: row.parent_id } : {}),
    ...(row.quote ? { quote: row.quote } : {}),
  };
}

/** Reply links and quotes need two optional columns; without them comments still sync, as separate comments. */
function missingThreadColumns(message: string): boolean {
  return /parent_id|quote/.test(message) && /column|schema cache/i.test(message);
}

export async function fetchCloudComments(userId: string, documentId: string): Promise<DocumentComment[]> {
  if (!isSupabaseConfigured() || getStorageOwner()!==`cloud:${userId}`) return [];
  const supabase = getSupabase();
  const query = (columns: string) => supabase
    .from('kaiwriter_comments')
    .select(columns)
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .order('created_at', { ascending: false });
  let { data, error } = await query('id, document_id, author_name, body, resolved, created_at, parent_id, quote');
  if (error && missingThreadColumns(error.message)) ({ data, error } = await query('id, document_id, author_name, body, resolved, created_at'));
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as unknown as Parameters<typeof rowToComment>[0][]).map(rowToComment);
}

export async function syncCommentsToCloud(userId: string, documentId: string): Promise<void> {
  if (!isSupabaseConfigured() || getStorageOwner()!==`cloud:${userId}`) return;
  const supabase = getSupabase();
  const doc = await getDocument(documentId);if(!doc) return;
  const local = await listComments(documentId);
  if (getStorageOwner()!==`cloud:${userId}`) return;

  if (local.length === 0) return;

  const rows = local.map((c) => ({
    id: c.id,
    user_id: userId,
    document_id: c.documentId,
    author_name: c.authorName,
    body: c.body,
    resolved: c.resolved,
    created_at: new Date(c.createdAt).toISOString(),
  }));
  let { error } = await supabase.from('kaiwriter_comments').upsert(rows.map((r, i) => ({ ...r, parent_id: local[i].parentId ?? null, quote: local[i].quote ?? null })));
  if (error && missingThreadColumns(error.message)) ({ error } = await supabase.from('kaiwriter_comments').upsert(rows));
  if (error) throw new Error(error.message);
}

/** Comments deleted on this device: removed from the cloud copy too, so they don't come back on the next merge. */
export async function deleteCloudComments(userId: string, ids: string[]): Promise<void> {
  if (!ids.length || !isSupabaseConfigured() || getStorageOwner()!==`cloud:${userId}`) return;
  const { error } = await getSupabase().from('kaiwriter_comments').delete().eq('user_id', userId).in('id', ids);
  if (error) throw new Error(error.message);
}

export async function mergeCommentsFromCloud(userId: string, documentId: string): Promise<void> {
  const [cloud, local] = await Promise.all([
    fetchCloudComments(userId, documentId),
    listComments(documentId),
  ]);
  if (getStorageOwner()!==`cloud:${userId}`) return;
  if (cloud.length === 0 && local.length === 0) return;
  if (cloud.length === 0) {
    await syncCommentsToCloud(userId, documentId);
    return;
  }
  if (local.length === 0) {
    await replaceCommentsForDocument(documentId, cloud);
    return;
  }
  const merged = new Map<string, DocumentComment>();
  for (const c of [...cloud, ...local]) merged.set(c.id, c);
  const result = [...merged.values()].sort((a, b) => b.createdAt - a.createdAt);
  await replaceCommentsForDocument(documentId, result);
  await syncCommentsToCloud(userId, documentId);
}
