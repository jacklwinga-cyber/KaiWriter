import {beforeEach,describe,it,expect} from 'vitest';
import {calendarToIcs,loadCalendar,saveCalendar,validateCalendarEvents,type CalendarEvent} from '../calendar';
import {setStorageOwner} from '../idb';
const event:CalendarEvent={id:'meeting',title:'Client, review; next steps',start:'2026-10-15T09:00',end:'2026-10-15T10:00',allDay:false,location:'Office',notes:'First line\nSecond line'};
beforeEach(()=>{localStorage.clear();setStorageOwner('guest');});
describe('calendar persistence and interoperability',()=>{
 it('separates events by workspace owner',()=>{saveCalendar([event]);setStorageOwner('another-user');expect(loadCalendar()).toEqual([]);setStorageOwner('guest');expect(loadCalendar()).toEqual([event]);});
 it('rejects invalid ranges before changing stored events',()=>{saveCalendar([event]);expect(()=>saveCalendar([{...event,end:'2026-10-14T09:00'}])).toThrow();expect(loadCalendar()).toEqual([event]);expect(()=>validateCalendarEvents([{...event,start:'invalid'}])).toThrow();});
 it('escapes calendar text and converts timed appointments to UTC',()=>{const ics=calendarToIcs([event]);expect(ics).toContain('SUMMARY:Client\\, review\\; next steps');expect(ics).toContain('DESCRIPTION:First line\\nSecond line');expect(ics).toMatch(/DTSTART:\d{8}T\d{6}Z/);expect(ics).toContain('UID:meeting@kaiwriter.local');});
 it('exports an exclusive end date for an inclusive all-day event',()=>{const ics=calendarToIcs([{...event,allDay:true,start:'2026-10-15',end:'2026-10-16'}]);expect(ics).toContain('DTSTART;VALUE=DATE:20261015');expect(ics).toContain('DTEND;VALUE=DATE:20261017');});
 it('folds UTF-8 text without splitting Unicode characters or exceeding 75 octets',()=>{const ics=calendarToIcs([{...event,title:'Résumé 日本語 '.repeat(40)}]);for(const line of ics.split('\r\n'))expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);expect(ics.replace(/\r\n /g,'')).toContain('SUMMARY:'+ 'Résumé 日本語 '.repeat(40));});
});
