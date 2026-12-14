import {expect,it} from 'vitest';
import {PRINT_PRESETS,calendarDays,printPixels,printDesignSvg,safePrintSize} from '../printDesign';
it('provides wearable placements, flyer and calendar sizes',()=>{for(const id of ['front','back','shoulder-left','shoulder-right','flyer-a4','calendar'])expect(PRINT_PRESETS.some(p=>p.id===id)).toBe(true);expect(printPixels(25.4)).toBe(300);expect(safePrintSize(900)).toBe(420);});
it('uses correct leap-year calendar dates and escapes user text',()=>{expect(calendarDays(2028,1).count).toBe(29);const svg=printDesignSvg('<svg></svg>',210,297,80,'<script>','A&B');expect(svg).toContain('&lt;script&gt;');expect(svg).toContain('A&amp;B');expect(svg).toContain('width="210mm"');});
