import {element} from '../system/ui.js'

const captions = {
  1:'North has control. South hasn’t connected yet.',
  3:'South connects. North still has control.',
  7:'South takes control. Both links stay open.',
  6:'North disconnects. South has control.'
}

export function illustration(ctx) {
  const figure = element('figure','handoff')
  figure.innerHTML = `
    <div class="map">
      <svg viewBox="0 0 640 260" aria-hidden="true">
        <path d="M68 65 572 195" stroke="#4a4d45" stroke-width="3" stroke-dasharray="6 8"/>
        <path class="trail" stroke="#2547d5" stroke-width="4"/>
        <g class="station north">
          <line x1="140" y1="160"/>
          <g transform="translate(140 160)">
            <rect x="-48" y="27" width="96" height="37" rx="18"/>
            <text y="53">North</text>
          </g>
        </g>
        <g class="station south">
          <line x1="500" y1="90"/>
          <g transform="translate(500 90)">
            <rect x="-48" y="-64" width="96" height="37" rx="18"/>
            <text y="-38">South</text>
          </g>
        </g>
        <g class="aircraft" transform="translate(68 65) rotate(14.5)">
          <path d="M28 0Q27-5 16-5H8L-2-32H-8L-5-5L-22-3L-27-12H-32L-30 0L-32 12H-27L-22 3L-5 5L-8 32H-2L8 5H16Q27 5 28 0Z" fill="#fff" stroke="#153943" stroke-width="2.5" stroke-linejoin="round"/>
          <path d="M-7-29H-2M-7 29H-2" stroke="#f16731" stroke-width="4"/>
          <path d="M18-2Q23 0 18 2H12V-2Z" fill="#153943"/>
        </g>
      </svg>
    </div>
    <figcaption>
      <small>Illustration · Sample data</small>
      <strong role="status">Loading the flight path…</strong>
      <div class="playback">
        <button disabled>Play</button>
        <input aria-label="Position along the route" type="range" min="0" max="100" value="0" disabled>
        <span>0%</span>
      </div>
      <div class="scenarios">
        <button disabled>Jump to handoff</button>
        <label><input type="checkbox" disabled> Delay the second link</label>
      </div>
    </figcaption>`
  const labels = figure.querySelectorAll('.station')
  for (const tower of labels) {
    tower.querySelector('g').insertAdjacentHTML('beforeend',`
      <circle r="23"/>
      <path d="M-7 14 0-6 7 14M-5 8H5M-9-13Q-16-6-10 1M9-13Q16-6 10 1" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <circle r="4" cy="-6" fill="white"/>`)
  }
  const plane = figure.querySelector('.aircraft')
  const trail = figure.querySelector('.trail')
  const [play,jump] = figure.querySelectorAll('button')
  const [range,later] = figure.querySelectorAll('input')
  const status = figure.querySelector('strong')
  const progress = figure.querySelector('.playback span')
  let track, request, previous

  function show(position) {
    const x = 68 + 5.04 * position, y = 65 + 1.3 * position
    const sample = Math.floor(position)
    plane.setAttribute('transform','translate(' + x + ' ' + y + ') rotate(14.5)')
    trail.setAttribute('d','M68 65 L' + x + ' ' + y)
    const state = track[sample]
    labels.forEach((tower,i)=>{
      const line = tower.querySelector('line')
      line.setAttribute('x2',x)
      line.setAttribute('y2',y)
      tower.classList.toggle('connected',!!(state & (1 << i)))
      tower.classList.toggle('control',!!(state & 4) === !!i)
    })
    if (progress.textContent !== sample + '%' || previous !== state) {
      range.value = sample
      range.setAttribute('aria-valuetext',sample + '% · ' + captions[state])
      progress.textContent = sample + '%'
    }
    if (previous !== state) status.textContent = captions[state]
    previous = state
  }
  function pause() {
    cancelAnimationFrame(request)
    request = undefined
    play.textContent = range.valueAsNumber === 100 ? 'Replay' : 'Play'
  }
  play.onclick = ()=>{
    if (request !== undefined) return pause()
    figure.scrollIntoView({block:'nearest'})
    const from = range.valueAsNumber % 100
    const start = performance.now()
    play.textContent = 'Pause'
    function advance(now) {
      if (!figure.isConnected || !figure.getClientRects().length) return pause()
      const next = Math.min(100,from + Math.max(0,now - start)/140)
      show(next)
      if (next === 100) pause()
      else request = requestAnimationFrame(advance)
    }
    request = requestAnimationFrame(advance)
  }
  range.oninput = ()=>{ pause(); show(range.valueAsNumber) }
  jump.onclick = ()=>{
    figure.scrollIntoView({block:'nearest'})
    show(track.findIndex(state=>state & 4))
    pause()
  }
  async function load() {
    pause()
    play.disabled = jump.disabled = range.disabled = later.disabled = true
    try {
      track = await ctx.request('handoff',{delayed:later.checked})
      if (ctx.signal.aborted) return
      show(range.valueAsNumber)
      play.disabled = jump.disabled = range.disabled = later.disabled = false
    } catch {
      status.textContent = 'Playback unavailable. Read about the handoff below.'
    }
  }
  later.onchange = load
  load()
  return figure
}
