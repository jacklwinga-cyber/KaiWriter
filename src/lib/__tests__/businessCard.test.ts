import {expect,it} from 'vitest';
import {DEFAULT_CARD,normalizeCard,cardDimensions,businessCardSvg} from '../businessCard';
it('supports standard trim sizes and portrait orientation',()=>{expect(cardDimensions(DEFAULT_CARD)).toEqual({width:85,height:55});expect(cardDimensions({...DEFAULT_CARD,size:'us',orientation:'portrait'})).toEqual({width:50.8,height:88.9});});
it('normalizes corners, bounds radius and escapes contact text',()=>{expect(normalizeCard({...DEFAULT_CARD,radius:99}).radius).toBe(8);const svg=businessCardSvg({...DEFAULT_CARD,name:'<script>',corners:'sharp'},'front');expect(svg).toContain('&lt;script&gt;');expect(svg).toContain('rx="0"');expect(svg).not.toContain('<script>');});
it('adds bleed to physical dimensions and omits guide marks from exports',()=>{const svg=businessCardSvg(DEFAULT_CARD,'back');expect(svg).toContain('width="91mm"');expect(svg).not.toContain('stroke-dasharray');expect(businessCardSvg(DEFAULT_CARD,'front',true)).toContain('stroke-dasharray');});
it('validates custom colours and typefaces and supports the generated Studio logo',()=>{
 const d=normalizeCard({...DEFAULT_CARD,ink:'red;bad',accent:'#123456',font:'<script>'});
 expect(d.ink).toBeUndefined();expect(d.font).toBe('Arial');
 const svg=businessCardSvg(d,'back',false,'<svg viewBox="0 0 1000 600"><circle r="20"/></svg>');
 expect(svg).toContain('<circle r="20"/>');expect(svg).toContain('#123456');
});
it('lets you put the accent stripe along the top, bottom or left, or leave it off, and runs it into the bleed',()=>{expect(businessCardSvg(DEFAULT_CARD,'front')).toContain('data-kw-stripe="top" x="-3" y="-3" width="91" height="7"');expect(businessCardSvg({...DEFAULT_CARD,stripe:'bottom'},'front')).toContain('data-kw-stripe="bottom"');expect(businessCardSvg({...DEFAULT_CARD,stripe:'left'},'front')).toContain('data-kw-stripe="left"');expect(businessCardSvg({...DEFAULT_CARD,stripe:'none'},'front')).not.toContain('data-kw-stripe');expect(businessCardSvg(DEFAULT_CARD,'back')).not.toContain('data-kw-stripe');expect(normalizeCard({...DEFAULT_CARD,stripe:'diagonal' as never}).stripe).toBe('top');});
