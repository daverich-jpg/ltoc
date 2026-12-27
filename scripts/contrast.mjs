// WCAG 2.1 contrast, read from the live tokens in src/styles.css so the check can't drift from the design.
import { readFileSync } from 'node:fs'
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const vars = sel => { const i = css.indexOf(sel + ' {'); return Object.fromEntries([...css.slice(i, css.indexOf('\n}', i)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()])) }
const light = vars(':root'), dark = { ...light, ...vars(":root[data-theme='dark']") }
const parse = c => {
  if (c.startsWith('#')) return [...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), 1]
  const n = c.match(/[\d.]+/g).map(Number); return [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1]
}
const lum = c => { const l = c.map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const PAIRS = [ // name, foreground, background, minimum
  ['statement', '--text', '--bg', 7], ['statement, second half', '--text-3', '--bg', 4.5],
  ['body', '--text-2', '--bg', 7], ['quiet text on a card', '--text-3', '--card', 4.5], ['quiet text on hover', '--text-3', '--surface-2', 4.5],
  ['needs you: ink on yellow', '--on-act', '--act', 7], ['needs you: hover', '--on-act', '--act-hover', 7],
  ['yellow mark outline (non-text)', '--act-line', '--bg', 3], ['yellow mark outline on map', '--act-line', '--map-land', 3],
  ['caution text', '--act-ink', '--bg', 4.5], ['caution text on tint', '--act-ink', '--act-bg', 4.5],
  ['next action button', '--on-solid', '--accent', 7], ['next action hover', '--on-solid', '--accent-hover', 7], ['next action pressed', '--on-solid', '--accent-press', 7],
  ['note', '--note-ink', '--note-bg', 4.5], ['focus ring (non-text)', '--focus', '--bg', 3], ['diversion on map (non-text)', '--diversion', '--map-land', 3],
  ['slow road on map', '--t-slow', '--map-land', 2.5], ['heavy road on map', '--t-heavy', '--map-land', 3], ['standstill on map', '--t-stand', '--map-land', 3],
  ['map label', '--text-3', '--map-land', 4.5], ['step still to come (dashed line)', '--text-4', '--bg', 2.5],
]
let failed = 0
for (const [name, t] of [['light', light], ['dark', dark]]) {
  console.log(`\n-- ${name} --`)
  for (const [n, f, b, min] of PAIRS) {
    const bg = parse(t[b]), fg = parse(t[f]); const r = ratio(fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])), bg.slice(0, 3))
    if (r < min) failed++
    console.log(r >= min ? 'PASS ' : 'FAIL ', r.toFixed(2).padStart(5), `(need ${min})`, n)
  }
}
process.exit(failed ? 1 : 0)
