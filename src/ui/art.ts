/** Original picture material for puzzles, portraits and evidence cards. */
import { officerLooks } from '../art/people'
import type { Officer } from '../sim/state'

const svg = (body: string, view = '0 0 64 64', cls = 'pic') => `<svg class="${cls}" viewBox="${view}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

/** Shoe soles: 0 bars, 1 zigzag, 2 dots. */
export function sole(i: number) {
  const inner = i === 0 ? '<path d="M18 18h28m-30 9h32M18 36h28m-25 9h22m-20 17h18" stroke-width="6"/>' : i === 1 ? '<path d="m19 16 26 10-26 10 25 10-19 9 14 9" stroke-width="6"/>'
    : '<g fill="currentColor" stroke="none"><circle cx="23" cy="21" r="5"/><circle cx="40" cy="21" r="5"/><circle cx="23" cy="36" r="5"/><circle cx="40" cy="36" r="5"/><circle cx="32" cy="52" r="5"/><circle cx="32" cy="65" r="5"/></g>'
  return svg('<path d="M29 4C13 4 9 18 10 32l4 15 1 11c0 12 7 19 17 19s17-7 17-19l1-11 4-15C56 18 50 4 35 4Z" fill="currentColor" fill-opacity=".15" stroke-width="2"/>' + inner, '0 0 64 84')
}
/** Tyre tracks: 0 straight ribs, 1 chevrons, 2 blocks. */
export function tyre(i: number) {
  const rows = [0, 1, 2, 3, 4].map(k => 8 + k * 15)
  const inner = i === 0 ? '<path d="M22 4v76M32 4v76M42 4v76" stroke-width="5"/>' : i === 1 ? rows.map(y => `<path d="m16 ${y} 16 9 16-9" stroke-width="6"/>`).join('')
    : rows.map((y, k) => `<g fill="currentColor" stroke="none"><rect x="${k % 2 ? 17 : 23}" y="${y}" width="11" height="9"/><rect x="${k % 2 ? 36 : 42}" y="${y}" width="8" height="9"/></g>`).join('')
  return svg('<rect x="12" y="2" width="40" height="80" rx="10" stroke-width="2" fill="currentColor" fill-opacity=".12"/>' + inner, '0 0 64 84')
}
/** Fingerprints: 0 whorl, 1 two arches, 2 loop. */
export function print(i: number) {
  const inner = i === 0 ? '<path d="M32 42c-3-3 3-7 6-3 5 7-6 14-13 7-8-9 0-23 13-21 15 3 16 25 3 33-19 11-33-8-28-25 6-20 34-23 44-6" stroke-width="3.5"/>'
    : i === 1 ? '<path d="M8 40q24-34 48 0M14 50q18-25 36 0M8 66q24-20 48 0M16 72q16-12 32 0" stroke-width="4"/>'
    : '<path d="M14 72V36c0-24 36-24 36 0 0 20-22 22-22 4M22 72V38c0-13 20-13 20 0M32 34v4M42 72c0-10 8-12 8-24" stroke-width="4"/>'
  return svg('<ellipse cx="32" cy="42" rx="29" ry="39" stroke-width="1.5" fill="currentColor" fill-opacity=".08"/>' + inner, '0 0 64 84')
}
const SYMBOLS = [
  '<path d="m32 8 7 16 17 2-13 12 4 17-15-9-15 9 4-17L8 26l17-2z" fill="#ffcb30"/>', '<circle cx="32" cy="32" r="22" fill="#45b7f0"/>', '<path d="M32 8 56 52H8z" fill="#ff5d73"/>',
  '<rect x="12" y="12" width="40" height="40" rx="6" fill="#45c46a"/>', '<path d="M32 54 10 32C-2 16 20 2 32 18 44 2 66 16 54 32z" fill="#b77cff"/>',
]
export const symbolName = ['stjärna', 'cirkel', 'triangel', 'fyrkant', 'hjärta']
export const symbol = (i: number) => svg(SYMBOLS[i].replace('fill=', 'stroke="#112c50" stroke-width="3" fill='))
export const drum = (i: number) => svg(`<ellipse cx="32" cy="22" rx="24" ry="10" fill="#fff" stroke-width="3"/><path d="M8 22v22c0 14 48 14 48 0V22" fill="${['#f34147', '#2b84ff', '#45b760'][i]}" stroke-width="3"/><path d="m12 8 14 12m26-12L38 20" stroke-width="4"/>`)
export const fan = (i: number) => symbol([1, 2, 3][i])
export const duck = () => svg('<ellipse cx="30" cy="42" rx="22" ry="14" fill="#ffd21c"/><circle cx="42" cy="24" r="13" fill="#ffd21c"/><path d="M52 25h11l-9 7z" fill="#ff7320"/><circle cx="45" cy="21" r="2.6" fill="#112c50"/>')
export const dots = (n: number) => `<span class="dots" aria-hidden="true">${'<i></i>'.repeat(n)}</span>`
/** Shapes for silhouette and map-piece fitting. */
const SHAPES = [
  '<path d="M32 6a8 8 0 0 1 0 16l14 8-4 6-6-3 4 25h-9l-1-14-1 14h-9l4-25-6 3-4-6 14-8a8 8 0 0 1 3-16z"/>',
  '<path d="M32 6a8 8 0 0 1 0 16h6l8 34H18l8-34h6a8 8 0 0 1 0-16zM46 20l12-8-6 14z"/>',
  '<path d="M20 8h24l-4 14 14 34H10l14-34zM6 26h12v8H6zm40 0h12v8H46z"/>',
]
export const statue = (i: number, shadow: boolean) => svg(`<g fill="${shadow ? '#233757' : '#c9d2e0'}" stroke="#112c50" stroke-width="2">${SHAPES[i]}</g>`)
const EDGES = ['M32 4 24 18l14 12-14 14 10 16', 'M32 4q18 14 0 28t0 28', 'M32 4h-10v18h18v18H26v20']
export const mapPiece = (i: number, left: boolean) => svg(`<path d="${left ? 'M4 4H' : 'M60 4H'}${EDGES[i].slice(1).replace(/^32 4/, '32')}${left ? 'H4z' : 'H60z'}" fill="#f6e2a8" stroke="#7c4a1c" stroke-width="2.5"/>`)

const ROT = [0, 90, 180, 270]
export const elbow = (r: number) => svg(`<rect x="2" y="2" width="60" height="60" rx="10" fill="#dfeaf7" stroke="none"/><g transform="rotate(${ROT[r]} 32 32)"><path d="M32 2v20q0 10 10 10h20" stroke="#16ab97" stroke-width="16" stroke-linecap="butt"/></g>`)
export const pipeEnd = (lamp: boolean, lit: boolean) => svg(lamp ? `<circle cx="32" cy="26" r="18" fill="${lit ? '#fff27a' : '#b9c4d4'}" stroke-width="3"/><path d="M24 44h16v8H24zM32 52v12" stroke-width="4"/>` : '<rect x="6" y="14" width="36" height="36" rx="8" fill="#ffcb30" stroke-width="3"/><path d="M42 32h22" stroke="#16ab97" stroke-width="16" stroke-linecap="butt"/><path d="m27 20-8 14h8l-3 12 11-16h-8z" fill="#112c50"/>')

export function portrait(officer: Officer) {
  const l = officerLooks[officer]
  return `<span class="face"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 67Q32 37 60 67" fill="#2044a2"/>${l.style === 'long' || l.style === 'curly' ? `<rect x="6" y="18" width="52" height="34" rx="16" fill="${l.hair}"/>` : ''}<rect x="11" y="12" width="42" height="44" rx="18" fill="${l.skin}"/><path d="M10 24H54V13Q30 0 10 13Z" fill="#184c9a"/><rect x="8" y="20" width="48" height="6" rx="3" fill="#112d4e"/><path d="m32 10 2 4 5 1-4 3 1 4-4-2-4 2 1-4-4-3 5-1" fill="#ffe347"/>${l.style === 'spiky' || l.style === 'bun' ? `<path d="M12 28l6-6 5 5 4-6 6 6 6-6 4 6 5-5 4 6" fill="${l.hair}"/>` : ''}<g fill="#282130"><ellipse cx="24" cy="35" rx="2.4" ry="3"/><ellipse cx="40" cy="35" rx="2.4" ry="3"/></g><path d="M26 43Q32 49 38 43" fill="none" stroke="#74342b" stroke-width="2.4" stroke-linecap="round"/></svg></span>`
}
