export const version = 'blood 0.0.25 (store vintage #e480e909)'

export async function guide(topic = '') {
  const response = await fetch(new URL('./blood-reference.json', import.meta.url), {
    credentials:'omit', redirect:'error', signal:AbortSignal.timeout(14000)
  })
  if (!response.ok) throw Error('Could not load Blood guide.')
  const {pages} = await response.json()
  const key = topic || 'overview'
  if (!Object.hasOwn(pages, key)) throw Error(`unknown guide topic: ${topic}`)
  return pages[key]
}

export function starter(name) {
  return `// ${name}.blood
priv fn area(width: i64, height: i64) -> i64 {
    width * height
}

pub fn main() -> i64 {
    area(6, 7)
}
`
}
