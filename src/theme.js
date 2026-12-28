// One palette per theme for the map. The interface colours are the matching variables in look.css.
import { LOOK, ROOM, ROOMS, SKIN } from './looks.js';
export const MAPS = {
  light: { land: '#F0EEE6', block: '#EBE8DD', park: '#DDE2CB', water: '#D3DFDC', wave: '#B4C8C5', building: '#E5E1D5', minor: '#E2DED1', rail: '#D3CEBF', street: '#DAD5C6', highway: '#CBC5B3', roadText: '#87867F', placeText: '#3D3D3A', halo: '#F0EEE6', label: '#141413', labelHalo: '#F0EEE6', cells: 1 },
  dark: { land: '#1A1A18', block: '#1E1E1B', park: '#20251B', water: '#1C2827', wave: '#2C3D3B', building: '#262521', minor: '#282723', rail: '#2E2D28', street: '#322F29', highway: '#423E35', roadText: '#87867F', placeText: '#C2C0B6', halo: '#1A1A18', label: '#FAF9F5', labelHalo: '#1A1A18', cells: .9 },
};
if (LOOK) MAPS.light = SKIN;
if (ROOM) Object.assign(MAPS, ROOMS);
const system = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
export const theme = () => LOOK ? 'light' : saved() || (system.matches ? 'dark' : 'light');
export function setTheme(t) { try { localStorage.setItem('theme', t); } catch { /* private mode: the choice lasts for this visit */ } document.documentElement.dataset.theme = t; }
export const onSystemTheme = f => system.addEventListener('change', () => LOOK || saved() || f(theme()));
