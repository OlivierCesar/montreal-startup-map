// One palette per theme for the map. The interface colours are the matching variables in skin.css.
import { LOOK, ROOMS, SKIN } from './looks.js';
export const MAPS = LOOK ? { light: SKIN, dark: SKIN } : ROOMS;
const system = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
export const theme = () => LOOK ? 'light' : saved() || (system.matches ? 'dark' : 'light');
export function setTheme(t) { try { localStorage.setItem('theme', t); } catch { /* private mode: the choice lasts for this visit */ } document.documentElement.dataset.theme = t; }
export const onSystemTheme = f => system.addEventListener('change', () => LOOK || saved() || f(theme()));
