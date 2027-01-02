/** A dictionary spelling result: where the word is and what to replace it with. */
export interface SpellingMatch {offset:number;original:string;suggestions:string[];contextualFirst?:true}
