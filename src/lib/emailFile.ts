import PostalMime from 'postal-mime';
import type {Address,Email} from 'postal-mime';
export type {Email};
export async function parseEmailFile(data:ArrayBuffer):Promise<Email>{
 if(data.byteLength>25*1024*1024)throw new Error('Choose an email smaller than 25 MB.');
 const {isOutlookMessage,parseOutlookMessage}=await import('./outlookMessage');
 if(isOutlookMessage(data)){const email=parseOutlookMessage(data);if((email.html?.length??0)+(email.text?.length??0)>10_000_000)throw new Error('Email text exceeds the reading limit.');return email;}
 const prefix=new TextDecoder().decode(data.slice(0,8192));
 if(!/^(from|to|subject|date|received|mime-version|content-type|message-id|return-path):/im.test(prefix))throw new Error('This does not look like an email message (EML or Outlook MSG).');
 const email=await PostalMime.parse(data,{attachmentEncoding:'arraybuffer',maxNestingDepth:20,maxPartCount:500,maxHeadersSize:256*1024,maxRfc822NestingDepth:5});
 if((email.html?.length??0)+(email.text?.length??0)>10_000_000)throw new Error('Email text exceeds the reading limit.');
 if(email.attachments.length>100)throw new Error('This email has too many attachments.');
 return email;
}
export function emailAddress(address?:Address):string{return !address?'':address.group?`${address.name}: ${address.group.map(emailAddress).join(', ')}`:address.name?`${address.name} <${address.address}>`:address.address;}
export function attachmentName(name:string|null,index:number){return (name||`attachment-${index+1}`).split('').map(c=>c==='/'||c==='\\'||c.charCodeAt(0)<32||c.charCodeAt(0)===127?'_':c).join('').slice(0,180)||`attachment-${index+1}`;}
