import {add,component,display,emit,run,view} from './host.js'
import * as arena from 'game/arena.js'
import * as duel from 'game/duel.js'
import * as pilot from 'game/pilot.js'
import * as arrival from 'game/arrival.js'
import {skyVersion} from 'game/daybreak.js'

const state = add({duel:component(duel)})
add({player:me,pilot:component(pilot)})
const ctx = display('Berk Tanks. Pick a tank and a map to duel the house gun.')
const glass = arena.textures.glass.source
function fit() {
  glass.width = ctx.canvas.width
  glass.height = ctx.canvas.height
}
fit()
on('resize',fit)
globalThis.gpu = {writeTexture(image) { ctx.drawImage(image,0,0,view.width,view.height) }}
duel.step(state)
run({
  ready:()=>skyVersion >= 6,
  step(dt) {
    arrival.step()
    arena.step(dt)
    duel.step(state)
  },
  frame:(now,dt)=>emit('frame',now,dt)
})
