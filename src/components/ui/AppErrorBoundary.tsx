import {Component,type ReactNode} from 'react';
export class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error){console.error('KaiWriter could not display this workspace.',error);}
 render(){if(!this.state.failed)return this.props.children;return <main style={{padding:32,maxWidth:680,margin:'40px auto',color:'var(--text-primary)'}} role="alert"><h1>KaiWriter could not open this view</h1><p style={{margin:'20px 0',lineHeight:1.6}}>Reload to try again, or return to your document library. Your saved documents have not been cleared. If this happens again, note the document and action that triggered it.</p><button onClick={()=>location.reload()} style={{padding:12,background:'var(--brand-primary)',color:'white',borderRadius:8}}>Reload app</button><a href="/app" style={{marginLeft:20,color:'var(--accent-primary)'}}>Open document library</a></main>;}
}
