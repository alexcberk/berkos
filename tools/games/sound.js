// A user gesture can enable recorded narration. Caption timing stays with
// the original speaker if this browser has no audio output.
let audio, clips
export function unlock() {
  if (!globalThis.AudioContext) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(()=>{})
  } catch {}
}
export function speaker() { return audio || {state:'suspended'} }

export function sound(clip) {
  if (!audio || audio.state !== 'running' || !Array.isArray(clip)) return null
  clips ??= files.bytes('terry.bin')
  let source
  const play = {playing:true,stop(){ play.playing = false; source?.stop() }}
  clips.then(data=>audio.decodeAudioData(data.buffer.slice(...clip))).then(buffer=>{
    if (!play.playing) return
    source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.onended = ()=>{ play.playing = false }
    source.start()
  }).catch(()=>{ play.playing = false; clips = undefined })
  return play
}
