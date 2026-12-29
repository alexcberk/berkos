import { element } from '../system/ui.js'
import { profileFooter } from '../system/contact.js'

export function mount(root, ctx) {
  root.classList.add('welcome')
  const page = element('div','postcard')
  page.innerHTML = `
    <div class="hello">
      <div class="introduction">
        <h1>Alex C. Berk</h1>
        <p>Software engineer</p>
        <div class="hello-actions">
          <button class="primary">Explore projects <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <figure>
        <img src="/assets/alex.png" width="360" height="360" alt="Alex Berk">
        <figcaption>Alex C. Berk</figcaption>
      </figure>
    </div>`
  const projects = page.querySelector('.hello-actions button')
  projects.onclick = () => ctx.open('collection')
  page.append(profileFooter(ctx))
  root.append(page)
}
