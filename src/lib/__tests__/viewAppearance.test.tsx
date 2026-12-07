import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {ViewRibbon} from '../../components/editor/ribbon/ViewRibbon';
import {ThemeProvider} from '../../contexts/ThemeProvider';
const reset=vi.fn();vi.mock('../../contexts/useEditorPreferences',()=>({useEditorPreferences:()=>({setZoom:reset})}));
afterEach(()=>{cleanup();reset.mockClear();});
it('changes and persists appearance from View and resets the real zoom preference',()=>{render(<ThemeProvider><ViewRibbon/></ThemeProvider>);fireEvent.change(screen.getByLabelText('Appearance'),{target:{value:'light'}});expect(localStorage.getItem('kaiwriter-theme')).toBe('light');expect(document.documentElement.classList.contains('dark-theme')).toBe(false);fireEvent.click(screen.getByRole('button',{name:'100% Zoom'}));expect(reset).toHaveBeenCalledWith(100);});
