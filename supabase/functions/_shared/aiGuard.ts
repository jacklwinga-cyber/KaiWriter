import { createClient } from 'npm:@supabase/supabase-js@2';
export const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
export function json(payload:unknown,status=200){return new Response(JSON.stringify(payload),{status,headers:{...cors,'Content-Type':'application/json'}});}
export async function guardAi(req:Request):Promise<Response|{body:Record<string,unknown>;key:string;model:string}> {
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return json({error:'POST required'},405);
 if(Deno.env.get('KAIWRITER_AI_ENABLED')!=='true')return json({error:'Online AI is disabled. Local writing tools remain available.'},503);
 const key=Deno.env.get('ANTHROPIC_API_KEY');const url=Deno.env.get('SUPABASE_URL');const anon=Deno.env.get('SUPABASE_ANON_KEY');const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!key||!url||!anon||!service)return json({error:'Online assistance is not configured'},503);
 const auth=req.headers.get('Authorization');if(!auth?.startsWith('Bearer '))return json({error:'Sign in to use online assistance'},401);
 const client=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:{user},error}=await client.auth.getUser();if(error||!user)return json({error:'Sign in again to use online assistance'},401);
 if(Number(req.headers.get('content-length')??0)>32000)return json({error:'Request too large'},413);
 const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let bytes=0;
 if(reader){while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>32000){await reader.cancel();return json({error:'Request too large'},413);}chunks.push(value);}}
 let body:Record<string,unknown>;
 try{const data=new Uint8Array(bytes);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}body=JSON.parse(new TextDecoder().decode(data));if(!body||Array.isArray(body)||typeof body!=='object')throw new Error();}catch{return json({error:'Invalid request'},400);}
 if(body.text!==undefined&&(typeof body.text!=='string'||body.text.length>8000))return json({error:'Choose text under 8,000 characters'},400);
 if(body.brief!==undefined&&(typeof body.brief!=='string'||body.brief.length>4000))return json({error:'Brief must be under 4,000 characters'},400);
 const admin=createClient(url,service);
 const daily=Math.min(100,Math.max(1,Number(Deno.env.get('KAIWRITER_AI_DAILY_REQUEST_LIMIT')??20)||20));
 const globalDaily=Math.min(10000,Math.max(1,Number(Deno.env.get('KAIWRITER_AI_GLOBAL_DAILY_LIMIT')??200)||200));
 const {data:allowed,error:limitError}=await admin.rpc('kaiwriter_consume_ai_quota',{p_user_id:user.id,p_user_limit:daily,p_global_limit:globalDaily});
 if(limitError)return json({error:'Usage checks are unavailable. Please try later.'},503);
 if(!allowed)return json({error:'Online assistance usage limit reached. Try again tomorrow or use local tools.'},429);
 return {body,key,model:Deno.env.get('KAIWRITER_ANTHROPIC_MODEL')??'claude-sonnet-4-20250514'};
}
export async function askAi(key:string,model:string,prompt:string) {
 const response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'},body:JSON.stringify({model,max_tokens:1800,messages:[{role:'user',content:prompt}]})});
 if(!response.ok)throw new Error('Provider unavailable');
 const payload=await response.json();const raw=payload.content?.find((b:{type:string})=>b.type==='text')?.text??'';
 const match=raw.match(/\{[\s\S]*\}/);if(!match)throw new Error('Invalid provider response');return JSON.parse(match[0]);
}
