import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {ThemeProvider} from '../../contexts/ThemeProvider';
import {useTheme} from '../../contexts/useTheme';
function Child(){const {theme}=useTheme();return <p>{theme}</p>;}
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();localStorage.clear();document.documentElement.classList.remove('dark-theme');});
describe('appearance startup',()=>{
 it('keeps a saved System preference after reopening',()=>{localStorage.setItem('kaiwriter-theme','system');vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));render(<ThemeProvider><Child/></ThemeProvider>);expect(screen.getByText('system')).toBeTruthy();expect(document.documentElement.classList.contains('dark-theme')).toBe(false);});
 it('does not crash the app when browser storage access is denied',()=>{vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new DOMException('Access denied','SecurityError');});vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('Access denied','SecurityError');});render(<ThemeProvider><Child/></ThemeProvider>);expect(screen.getByText('dark')).toBeTruthy();});
});
