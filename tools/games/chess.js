import {component,run,view} from './host.js'
import * as game from 'game/game.js'
import {voice} from 'game/terry/voice.js'
import {LINES} from 'game/terry/lines.js'

const seat = {player:me,game:component(game)}
const words = document.createElement('div')
words.setAttribute('role','status')
words.style.cssText = 'position:absolute;bottom:0;left:0;right:0;z-index:30;text-align:center;padding:6px 14px;color:#554e41;font:15px/1.2 system-ui;pointer-events:none'
document.body.appendChild(words)
function fit() {
  view.safeArea[3] = view.height - (view.height < 280 ? 0 : 48)
}
on('resize',fit)
fit()
run({
  step() {
    game.step(seat)
    const line = view.height >= 280 && !seat.game.silent && LINES[voice.line] || ''
    if (words.textContent !== line) words.textContent = line
  },
  frame(){}
})
