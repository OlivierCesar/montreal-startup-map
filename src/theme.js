import { LOOK } from './looks/index.js';
// One palette per theme for the map. The interface colours are the matching variables in style.css.
export const MAPS = LOOK.maps ?? {
  light: { land: '#FCFDFD', block: '#F5F7F8', park: '#EDF5EE', water: '#DDE7F1', building: '#EFF2F4', minor: '#EBEEF1', rail: '#DFE4E8', street: '#E3E8EC', highway: '#D3DAE0', roadText: '#7B8791', placeText: '#3D4A55', halo: '#FCFDFD', label: '#0B1220', labelHalo: '#FFFFFF', cells: 1 },
  dark: { land: '#0F1113', block: '#131619', park: '#121A16', water: '#1C2530', building: '#1A1E22', minor: '#1D2125', rail: '#23282D', street: '#262B30', highway: '#343B42', roadText: '#77828C', placeText: '#A3AEB8', halo: '#0F1113', label: '#EDF1F4', labelHalo: '#0F1113', cells: .85 },
};
const system = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
export const theme = () => saved() || (system.matches ? 'dark' : 'light');
export function setTheme(t) { try { localStorage.setItem('theme', t); } catch { /* private mode: the choice lasts for this visit */ } document.documentElement.dataset.theme = t; }
export const onSystemTheme = f => system.addEventListener('change', () => saved() || f(theme()));
