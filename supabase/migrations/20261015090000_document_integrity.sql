-- Optimistic concurrency with persistent tombstones; apply before enabling cloud sync.
alter table public.kaiwriter_documents
  add column if not exists cloud_version bigint not null default 1,
  add column if not exists deleted_at bigint,
  add column if not exists purged_at bigint,
  add column if not exists folder_id text,
  add column if not exists folder_name text,
  add column if not exists pinned boolean not null default false,
  add column if not exists page_layout jsonb,
  add column if not exists client_id text,
  add column if not exists client_name text;

create or replace function public.kaiwriter_sync_document(p_document jsonb, p_base_version bigint, p_user_id uuid)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare uid uuid := auth.uid(); existing public.kaiwriter_documents; saved public.kaiwriter_documents;
begin
  if uid is null or uid is distinct from p_user_id then raise exception 'Account changed; sync cancelled'; end if;
  if coalesce(length(p_document->>'id'),0) not between 1 and 200 or octet_length(p_document::text)>15000000 then
    raise exception 'Invalid document or document too large';
  end if;
  -- Serializes creation as well as updates for the same owner/document.
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || (p_document->>'id'),0));
  select * into existing from public.kaiwriter_documents where user_id=uid and id=p_document->>'id' for update;
  if found and (existing.cloud_version <> p_base_version or existing.purged_at is not null) then
    return jsonb_build_object('conflict',true,'document',to_jsonb(existing));
  end if;
  if existing.id is null and p_base_version <> 0 then raise exception 'Cloud document missing; restore from backup'; end if;
  insert into public.kaiwriter_documents(id,user_id,name,content,template_id,last_modified,branding,
    cloud_version,deleted_at,purged_at,folder_id,folder_name,pinned,page_layout,client_id,client_name)
  values (p_document->>'id',uid,left(coalesce(p_document->>'name','Untitled Document'),500),
    coalesce(p_document->>'content',''),p_document->>'template_id',(p_document->>'last_modified')::bigint,
    p_document->'branding',1,(p_document->>'deleted_at')::bigint,(p_document->>'purged_at')::bigint,
    p_document->>'folder_id',p_document->>'folder_name',coalesce((p_document->>'pinned')::boolean,false),
    p_document->'page_layout',p_document->>'client_id',p_document->>'client_name')
  on conflict(user_id,id) do update set name=excluded.name,content=excluded.content,template_id=excluded.template_id,
    last_modified=excluded.last_modified,branding=excluded.branding,cloud_version=kaiwriter_documents.cloud_version+1,
    deleted_at=excluded.deleted_at,purged_at=excluded.purged_at,folder_id=excluded.folder_id,folder_name=excluded.folder_name,
    pinned=excluded.pinned,page_layout=excluded.page_layout,client_id=excluded.client_id,client_name=excluded.client_name,updated_at=now()
  returning * into saved;
  if saved.purged_at is not null then delete from public.kaiwriter_comments where user_id=uid and document_id=saved.id; end if;
  return jsonb_build_object('conflict',false,'document',to_jsonb(saved));
end $$;
revoke all on function public.kaiwriter_sync_document(jsonb,bigint,uuid) from public,anon;
grant execute on function public.kaiwriter_sync_document(jsonb,bigint,uuid) to authenticated;

-- Legacy clients also advance the server version; stale clients cannot erase tombstones.
create or replace function public.kaiwriter_document_version_guard()
returns trigger language plpgsql set search_path=public as $$
begin
 if old.purged_at is not null then raise exception 'Document permanently deleted'; end if;
 new.cloud_version := old.cloud_version + 1;
 if new.purged_at is not null then
  new.content := ''; new.branding := null; new.name := 'Deleted document';
  new.folder_id := null; new.folder_name := null; new.client_id := null; new.client_name := null;
 end if;
 return new;
end $$;
drop trigger if exists kaiwriter_document_version_guard on public.kaiwriter_documents;
create trigger kaiwriter_document_version_guard before update on public.kaiwriter_documents
 for each row execute function public.kaiwriter_document_version_guard();
drop policy if exists kaiwriter_docs_delete_own on public.kaiwriter_documents;
