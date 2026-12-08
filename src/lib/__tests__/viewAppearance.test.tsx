import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {ViewRibbon} from '../../components/editor/ribbon/ViewRibbon';
import {ThemeProvider} from '../../contexts/ThemeProvider';
const reset=vi.fn();const setViewMode=vi.fn();
vi.mock('../../contexts/useEditorPreferences',()=>({useEditorPreferences:()=>({viewMode:'print',zoom:150,zoomIn:vi.fn(),zoomOut:vi.fn(),resetZoom:reset,setViewMode})}));
afterEach(()=>{cleanup();reset.mockClear();setViewMode.mockClear();localStorage.clear();});
it('changes and persists appearance from View and resets the real zoom preference',()=>{
 render(<ThemeProvider><ViewRibbon/></ThemeProvider>);
 fireEvent.click(screen.getByRole('button',{name:/^Appearance/}));
 fireEvent.click(screen.getByRole('menuitemradio',{name:'Light'}));
 expect(localStorage.getItem('kaiwriter-theme')).toBe('light');
 expect(document.documentElement.classList.contains('dark-theme')).toBe(false);
 fireEvent.click(screen.getByRole('button',{name:/150% → 100%/}));
 expect(reset).toHaveBeenCalled();
});
it('switches views and shows formatting marks',()=>{
 render(<ThemeProvider><ViewRibbon/></ThemeProvider>);
 expect(screen.getByRole('button',{name:'Print Layout'}).getAttribute('aria-pressed')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'Read Mode'}));
 expect(setViewMode).toHaveBeenCalledWith('read');
 fireEvent.click(screen.getByRole('checkbox',{name:'Formatting marks'}));
 expect(JSON.parse(localStorage.getItem('kaiwriter-page-guides')??'{}').marks).toBe(true);
 expect((screen.getByRole('checkbox',{name:'Gridlines'}) as HTMLInputElement).checked).toBe(true);
});
