import {add,component,controls,display,run,view} from './host.js'
import * as hands from 'game/hands.js'
import * as stride from 'game/stride.js'
import * as game from 'game/game.js'
import {PHASE} from 'game/sim/const.js'
import {V,look,wide,tall} from 'game/view/glass.js'
import {frame} from 'game/view/frame.js'

const screen = display('Unwrapped. Move with WASD or the arrow keys. Space to act, Shift to dash.')
const director = add({game:component(game),stride:component(stride)})
const seat = add({player:me,hands:component(hands)})
function fit() {
  wide.width = tall.height = Math.max(screen.canvas.width,screen.canvas.height)
  wide.height = tall.width = Math.min(screen.canvas.width,screen.canvas.height)
}
fit()
on('resize',fit)
run({
  step(dt) {
    controls(seat.hands,hands)
    hands.step(seat,dt)
    game.step(director,dt)
    look()
    // The address and tab bars can leave less space than the native
    // calendar's minimum size. Keep the level card clear of the controls.
    if (director.game.phase === PHASE.LOBBY) {
      V.tall ||= V.W < 540 && V.H > V.W * .82
      V.u = V.tall ? Math.min(V.u,V.H/780) : Math.min(V.u,V.W/1060,V.H/440)
    }
    frame(V,dt)
    screen.drawImage(V.glass,0,0,view.width,view.height)
  },
  frame(){}
})
