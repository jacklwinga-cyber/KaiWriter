export const PREPARE_APP_UPDATE='kaiwriter-prepare-app-update';
export type AppUpdatePreparation={tasks:Promise<void>[];navigateToDashboard:boolean};
/** Editors register a durable save before we leave them for the dashboard. */
export async function prepareAppUpdate(navigateToDashboard=true):Promise<boolean>{
 const detail:AppUpdatePreparation={tasks:[],navigateToDashboard};
 window.dispatchEvent(new CustomEvent<AppUpdatePreparation>(PREPARE_APP_UPDATE,{detail}));
 if(!detail.tasks.length)return false;
 await Promise.all(detail.tasks);
 return true;
}
