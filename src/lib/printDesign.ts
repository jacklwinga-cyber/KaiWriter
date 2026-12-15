export const PRINT_PRESETS=[
 {id:'front',name:'T-shirt · front',width:280,height:350,placement:'Centred front'},
 {id:'back',name:'T-shirt · back',width:300,height:400,placement:'Centred back'},
 {id:'chest-left',name:'T-shirt · left chest',width:100,height:100,placement:'Wearer’s left chest'},
 {id:'chest-right',name:'T-shirt · right chest',width:100,height:100,placement:'Wearer’s right chest'},
 {id:'shoulder-left',name:'T-shirt · left shoulder / sleeve',width:80,height:80,placement:'Wearer’s left sleeve'},
 {id:'shoulder-right',name:'T-shirt · right shoulder / sleeve',width:80,height:80,placement:'Wearer’s right sleeve'},
 {id:'flyer-a4',name:'Flyer · A4',width:210,height:297,placement:'A4 portrait'},
 {id:'flyer-a5',name:'Flyer · A5',width:148,height:210,placement:'A5 portrait'},
 {id:'calendar',name:'Calendar · A4 monthly',width:210,height:297,placement:'Logo header and monthly calendar'},
 {id:'card',name:'Business card',width:85,height:55,placement:'Landscape card'},
 {id:'poster',name:'Poster · A3',width:297,height:420,placement:'A3 portrait'},
] as const;
export function printPixels(mm:number){return Math.round(mm/25.4*300);}
export function safePrintSize(value:number){return Math.max(30,Math.min(420,Number.isFinite(value)?value:100));}
export function calendarDays(year:number,month:number){return {offset:(new Date(year,month,1).getDay()+6)%7,count:new Date(year,month+1,0).getDate()};}
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function printDesignSvg(logo:string,width:number,height:number,scale:number,heading:string,body:string,calendar?:{year:number;month:number}){
 const w=safePrintSize(width),h=safePrintSize(height);const logoWidth=w*Math.min(.9,Math.max(.1,scale/100));const logoHeight=logoWidth*.6;const top=calendar?h*.06:h*.15;
 const artwork=logo.replace(/<svg[^>]*>/,`<svg x="${(w-logoWidth)/2}" y="${top}" width="${logoWidth}" height="${logoHeight}" viewBox="0 0 1000 600">`);
 let content='';if(calendar){const {offset,count}=calendarDays(calendar.year,calendar.month);const start=h*.47,cellW=(w-20)/7,cellH=(h-start-15)/7;content+=`<text x="${w/2}" y="${start-8}" text-anchor="middle" font-size="7">${escape(new Date(calendar.year,calendar.month).toLocaleString('en-GB',{month:'long',year:'numeric'}))}</text>`;for(let i=0;i<7;i++)content+=`<text x="${10+cellW*(i+.5)}" y="${start}" text-anchor="middle" font-size="3.5">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]}</text>`;for(let n=1;n<=count;n++){const i=offset+n-1;content+=`<text x="${10+cellW*(i%7+.5)}" y="${start+cellH*(Math.floor(i/7)+1)}" text-anchor="middle" font-size="4">${n}</text>`;}}
 else{content=`<text x="${w/2}" y="${Math.min(h*.7,top+logoHeight+12)}" text-anchor="middle" font-size="${Math.min(9,w/20)}">${escape(heading.slice(0,60))}</text>`;body.split('\n').slice(0,5).forEach((line,i)=>content+=`<text x="${w/2}" y="${Math.min(h*.7,top+logoHeight+12)+10+i*6}" text-anchor="middle" font-size="4">${escape(line.slice(0,90))}</text>`);}
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">${artwork}<g fill="#162c43" font-family="Arial">${content}</g></svg>`;
}

/** Print Studio settings kept per workspace, so they survive switching studio sections or reloading. */
export interface PrintStudioSettings { preset: string; width: number; height: number; scale: number; heading: string; body: string; year: number; month: number }
export function defaultPrintSettings(now = new Date()): PrintStudioSettings {
  const p = PRINT_PRESETS.find((x) => x.id === 'front') ?? PRINT_PRESETS[0];
  return { preset: p.id, width: 280, height: 350, scale: 80, heading: '', body: '', year: now.getFullYear(), month: now.getMonth() };
}
/** Reads stored settings, keeping only valid values (anything else falls back to the default). */
export function normalizePrintSettings(raw: unknown, now = new Date()): PrintStudioSettings {
  const d = defaultPrintSettings(now);
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fb);
  const preset = typeof o.preset === 'string' && PRINT_PRESETS.some((p) => p.id === o.preset) ? o.preset : d.preset;
  return {
    preset,
    width: typeof o.width === 'number' ? safePrintSize(o.width) : d.width,
    height: typeof o.height === 'number' ? safePrintSize(o.height) : d.height,
    scale: num(o.scale, 10, 90, d.scale),
    heading: typeof o.heading === 'string' ? o.heading.slice(0, 60) : '',
    body: typeof o.body === 'string' ? o.body.slice(0, 450) : '',
    year: num(o.year, 1900, 2200, d.year),
    month: num(o.month, 0, 11, d.month),
  };
}
