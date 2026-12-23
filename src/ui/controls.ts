import { MODE_DEFINITIONS } from '../render/modes/index.ts'
import { applyChanges, DEFAULTS, MODES, PRESETS, RANGES, type Settings } from '../settings.ts'
import { element } from './dom.ts'

const STORAGE_KEY = 'audio-visualizer-settings'
const AS_PLAIN_NUMBER = new Set(['barCount', 'customWidth', 'customHeight'])

/** Keeps the form, the saved settings and the rest of the app in step. */
export function createControls(onChange: (settings: Settings) => void) {
  const form = element<HTMLFormElement>('controls')
  let settings = load()

  element('modes').append(...MODES.map((mode) => {
    const label = document.createElement('label')
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'mode', value: mode })
    const text = document.createElement('span')
    text.textContent = MODE_DEFINITIONS[mode].label
    label.append(input, text)
    return label
  }))
  for (const [name, [min, max]] of Object.entries(RANGES)) {
    const input = form.elements.namedItem(name) as HTMLInputElement
    input.min = String(min)
    input.max = String(max)
  }

  function show(skip?: EventTarget | null) {
    for (const [name, value] of Object.entries(settings)) {
      const field = form.elements.namedItem(name)
      if (field === null) continue
      if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = Boolean(value)
      // Rewriting the field being typed in would move the cursor or fight the typing.
      else if (field !== skip) (field as HTMLInputElement | HTMLSelectElement | RadioNodeList).value = String(value)
      const output = field instanceof HTMLInputElement ? field.parentElement?.querySelector('output') : null
      if (output) output.textContent = AS_PLAIN_NUMBER.has(name) ? String(value) : `${Math.round(Number(value) * 100)}%`
    }
    for (const row of form.querySelectorAll<HTMLElement>('[data-modes]')) {
      row.hidden = !row.dataset.modes?.split(' ').includes(settings.mode)
    }
    const colors = { custom: 3, gradient: 2, mono: 1, rainbow: 0, image: 0 }[settings.scheme]
    element('swatches').hidden = colors === 0
    ;[1, 2, 3].forEach((n) => {
      (form.elements.namedItem(`color${n}`) as HTMLInputElement).hidden = n > colors
    })
    element('custom-size').hidden = settings.aspect !== 'custom'
    element('quality-row').hidden = settings.aspect === 'custom'
  }

  function change(changes: Partial<Record<keyof Settings, unknown>>, source?: EventTarget | null) {
    settings = applyChanges(settings, changes)
    show(source)
    save(settings)
    onChange(settings)
  }

  form.addEventListener('submit', (event) => event.preventDefault())
  form.addEventListener('input', ({ target }) => {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement) || !target.name) return
    const numeric = target.type === 'range' || target.type === 'number'
    // Half-typed sizes are out of range. Wait until the field is left before clamping them.
    const { badInput, rangeOverflow, rangeUnderflow } = target.validity
    if (target.type === 'number' && (badInput || rangeOverflow || rangeUnderflow || target.value === '')) return
    const value = target instanceof HTMLInputElement && target.type === 'checkbox' ? target.checked
      : numeric ? Number(target.value) : target.value
    change({ [target.name]: value }, target)
  })
  form.addEventListener('change', ({ target }) => {
    if (target instanceof HTMLInputElement && target.type === 'number' && target.value !== '') {
      change({ [target.name]: Number(target.value) })
    } else show()
  })
  form.addEventListener('click', ({ target }) => {
    const preset = (target as HTMLElement).dataset.preset
    if (preset && preset in PRESETS) change(PRESETS[preset as keyof typeof PRESETS])
  })

  show()
  return {
    get settings() { return settings },
    change,
  }
}

function load(): Settings {
  const defaults = applyChanges(DEFAULTS, {
    reduceFlashing: matchMedia('(prefers-reduced-motion: reduce)').matches,
  })
  try {
    return applyChanges(defaults, JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return defaults
  }
}

function save(settings: Settings): void {
  try {
    // Titles belong to one song, so they are not carried over to the next visit.
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, title: '', artist: '' }))
  } catch {
    // Private windows can refuse storage. The app works without it.
  }
}
