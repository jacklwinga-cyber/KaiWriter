import {parse,format,unit,type MathNode} from 'mathjs';
export type MathRequest={mode:string;expression:string;a:string;b:string;c:string;values:string;from:string;to:string};
export type MathAnswer={answer:string;steps:string[]};
const functions=new Set(['sqrt','cbrt','sin','cos','tan','asin','acos','atan','log','log10','exp','abs','round','floor','ceil','factorial','gcd','lcm','det','inv','transpose','mean','median','sum','std','variance','max','min','pow','nthRoot']);
const print=(n:unknown)=>{if(typeof n==='function'||typeof n==='string')throw new Error('Enter a numeric calculation.');const text=format(n as number,{precision:12});if(/Infinity|NaN|undefined/.test(text))throw new Error('No finite result. Check division by zero and the function domain.');return text;};
function number(s:string){if(!s.trim()||!Number.isFinite(Number(s)))throw new Error('Enter a finite number in every required field.');return Number(s);}
export function calculateMath(r:MathRequest):MathAnswer{
 const steps:string[]=[];
 if(r.mode==='expression'){
  if(!r.expression.trim()||r.expression.length>500)throw new Error('Enter an expression of up to 500 characters.');
  const node=parse(r.expression.replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/'));let count=0;
  const visit=(n:MathNode,depth:number)=>{
   if(++count>150||depth>15)throw new Error('This expression is too large. Split it into smaller calculations.');
   if(!['ConstantNode','SymbolNode','OperatorNode','FunctionNode','ParenthesisNode','ArrayNode'].includes(n.type))throw new Error('Assignments, property access, ranges and program code are not supported.');
   if(n.type==='SymbolNode'&&!['pi','e','i',...functions].includes(n.toString()))throw new Error('Unknown symbol. Use numbers, pi, e or i. Use equation mode to solve for x.');
   if(n.type==='ConstantNode'&&typeof (n as unknown as {value:unknown}).value!=='number')throw new Error('Only numeric constants are supported.');
   if(n.type==='FunctionNode'){const fn=(n as unknown as {fn:MathNode}).fn.toString();if(!functions.has(fn))throw new Error('Unsupported function. Try sqrt, sin, cos, log, det, mean or the other listed functions.');}
   if(n.type==='OperatorNode'&&!['+','-','*','/','^','%','!'].includes((n as unknown as {op:string}).op))throw new Error('Unsupported operator.');
   n.forEach(child=>visit(child,depth+1));
   const args=(n as unknown as {args?:MathNode[]}).args;
   const op=(n as unknown as {op?:string}).op;const fn=(n as unknown as {fn?:MathNode}).fn?.toString();
   if((op==='^'||fn==='pow')&&args&&Math.abs(Number(args[1]?.evaluate()))>1000)throw new Error('Exponents must be between −1000 and 1000.');
   if((op==='!'||fn==='factorial')&&args){const x=Number(args[0].evaluate());if(x<0||x>170||!Number.isInteger(x))throw new Error('Factorial supports whole numbers from 0 to 170.');}
   if(n.type==='OperatorNode'||n.type==='FunctionNode'){const value=n.evaluate();const rendered=print(value);if(/Infinity|NaN|undefined/.test(rendered))throw new Error('No finite result. Check division by zero and the function domain.');if(steps.length<40)steps.push(`${n.toString()} = ${rendered}`);}
  };visit(node,0);const answer=print(node.evaluate());if(/Infinity|NaN|undefined/.test(answer))throw new Error('No finite result.');return {answer,steps:steps.length?steps:[`${r.expression} = ${answer}`]};
 }
 const a=r.mode==='statistics'?0:number(r.a);
 if(r.mode==='linear'){const b=number(r.b),c=number(r.c);steps.push(`${a}x + (${b}) = ${c}`,`Subtract ${b} from both sides: ${a}x = ${print(c-b)}`);if(a===0)return {answer:b===c?'Infinitely many solutions':'No solution',steps:[...steps,'The coefficient of x is zero; compare the remaining constants.']};const x=(c-b)/a;return {answer:`x = ${print(x)}`,steps:[...steps,`Divide both sides by ${a}: x = ${print(c-b)} / ${a} = ${print(x)}`]};}
 if(r.mode==='quadratic'){const b=number(r.b),c=number(r.c);if(a===0)throw new Error('For a quadratic, a must not be zero. Use linear equation mode.');const d=b*b-4*a*c;steps.push(`${a}x² + (${b})x + (${c}) = 0`,`Discriminant D = b² − 4ac = (${b})² − 4 × ${a} × ${c} = ${print(d)}`,'Quadratic formula: x = (−b ± √D) / (2a)');if(d<0){const real=-b/(2*a),imag=Math.sqrt(-d)/Math.abs(2*a);return {answer:`x = ${print(real)} ± ${print(imag)}i`,steps:[...steps,`D < 0, so √D = ${print(Math.sqrt(-d))}i`,`Real part = −b/(2a) = ${print(real)}; imaginary magnitude = √(−D)/|2a| = ${print(imag)}`]};}const x1=(-b+Math.sqrt(d))/(2*a),x2=(-b-Math.sqrt(d))/(2*a);return {answer:`x₁ = ${print(x1)}, x₂ = ${print(x2)}`,steps:[...steps,`√D = ${print(Math.sqrt(d))}; 2a = ${print(2*a)}`,`x₁ = (${print(-b)} + ${print(Math.sqrt(d))}) / ${print(2*a)} = ${print(x1)}`,`x₂ = (${print(-b)} − ${print(Math.sqrt(d))}) / ${print(2*a)} = ${print(x2)}`]};}
 if(r.mode==='percentage'){const b=number(r.b);return {answer:print(a*b/100),steps:[`Find ${a}% of ${b}`,`Convert to a decimal: ${a} / 100 = ${print(a/100)}`,`Multiply: ${print(a/100)} × ${b} = ${print(a*b/100)}`]};}
 if(r.mode==='statistics'){const data=r.values.split(/[\s,;]+/).filter(Boolean).map(number);if(!data.length||data.length>200)throw new Error('Enter between 1 and 200 numbers.');const sorted=[...data].sort((a,b)=>a-b),sum=data.reduce((a,b)=>a+b,0),mean=sum/data.length,median=(sorted[Math.floor((data.length-1)/2)]+sorted[Math.floor(data.length/2)])/2;const variance=data.reduce((n,x)=>n+(x-mean)**2,0)/data.length;return {answer:`Mean ${print(mean)}; median ${print(median)}; population standard deviation ${print(Math.sqrt(variance))}`,steps:[`Count n = ${data.length}; sum = ${print(sum)}`,`Mean = sum / n = ${print(sum)} / ${data.length} = ${print(mean)}`,`Sorted values: ${sorted.join(', ')}`,`Median (middle value, or mean of two middle values) = ${print(median)}`,`Population variance = Σ(x − mean)² / n = ${print(variance)}`,`Population standard deviation = √variance = ${print(Math.sqrt(variance))}`]};}
 if(r.mode==='conversion'){const allowed=['mm','cm','m','km','inch','ft','mile','mg','g','kg','lb','s','minute','hour','day','degC','degF','K'];if(!allowed.includes(r.from)||!allowed.includes(r.to))throw new Error('Choose supported units.');const value=unit(a,r.from).toNumber(r.to);return {answer:`${print(value)} ${r.to}`,steps:[`Start with ${a} ${r.from}`,`Convert between compatible units: ${print(value)} ${r.to}`]};}
 throw new Error('Choose a supported mathematics mode.');
}
