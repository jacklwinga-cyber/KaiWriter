import {createContext,useContext} from 'react';
export interface PwaState {
  installed:boolean; canPrompt:boolean; updateReady:boolean;
  install:()=>Promise<void>; update:()=>void;
}
export const PwaContext=createContext<PwaState|null>(null);
export function usePwa(){const value=useContext(PwaContext);if(!value)throw new Error('PWA provider is missing.');return value;}
