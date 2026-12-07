import {describe,it,expect} from 'vitest';
import {DOCUMENT_TEMPLATES,getTemplateById} from '../../data/templates';
import {applyMergeFields,extractBracketTokens,extractWizardFields} from '../mergeFields';
import {lexicalToPlainText} from '../exportPlainText';
import {validateDocumentContent} from '../validateDocument';
describe('template wizard substitutions',()=>{
 it('recognizes actual placeholders without treating serialized arrays as fields',()=>{
  const content=JSON.stringify({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text:'[Your Name]'},{type:'text',text:' – [Client Name]'}]}]}});
  expect(extractBracketTokens(content)).toEqual(['[Your Name]','[Client Name]']);
  expect(extractWizardFields(content).map(f=>f.id)).toEqual(['yourName','clientName']);
 });
 it('fills the business letter sender, company, recipient and signature text',()=>{
  const content=getTemplateById('business-letter')!.content;const fields=extractWizardFields(content,'business-letter');
  const merged=applyMergeFields(content,fields,{yourName:'Example Writer',yourCompany:'Example Studio',clientName:'Example Client',clientCompany:'Example Organization',date:'15 October 2026'});validateDocumentContent(merged);
  const text=lexicalToPlainText(JSON.parse(merged));expect(text).toContain('Example Writer');expect(text).toContain('Example Studio');expect(text).toContain('Dear Example Client');expect(text).toContain('Example Organization');expect(text).not.toContain('[Your Name]');
 });
 it('keeps reporting dates separate and never substitutes a recipient title with their name',()=>{
  const content=JSON.stringify({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text:'[Start Date] to [End Date]. [Recipient Name], [Recipient Title]'}]}]}});
  const fields=extractWizardFields(content);const merged=applyMergeFields(content,fields,{startDate:'2026-10-01',endDate:'2026-10-31',clientName:'Example Client'});
  expect(lexicalToPlainText(JSON.parse(merged))).toContain('2026-10-01 to 2026-10-31. Example Client, [Recipient Title]');
 });
 for(const template of DOCUMENT_TEMPLATES)it(`creates valid filled content for ${template.id}`,()=>{
  const fields=extractWizardFields(template.content,template.id);expect(fields.every(f=>f.tokens.every(t=>!t.includes('"type"')))).toBe(true);
  const values=Object.fromEntries(fields.map(f=>[f.id,f.type==='date'?'15 October 2026':f.type==='currency'?'£1,200':'Example "Studio"']));
  validateDocumentContent(applyMergeFields(template.content,fields,values));
 });
});
