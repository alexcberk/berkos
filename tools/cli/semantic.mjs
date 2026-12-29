import { readFileSync, writeFileSync } from 'node:fs'

function declaration(file, pattern) {
  const matches = readFileSync(file, 'utf8').match(pattern)
  if (matches?.length !== 1) throw Error('Check Blood declarations in ' + file)
  return matches[0]
}

// Keep just the portable operations. SystemStdio binds native descriptors.
const sys = 'std/sys.blood'
const host = 'std/sys/host.blood'
const source = [
  declaration(sys, /^pub enum std\.sys\.IoKind \{[^]*?^\}/gm),
  declaration(sys, /^pub struct std\.sys\.IoError \{[^]*?^\}/gm),
  'pub shareable service std.sys.Stdio {',
  declaration(host, /^    fn write_out\(.*;$/gm),
  declaration(host, /^    fn write_err_bytes\(.*;$/gm),
  declaration(host, /^    fn eprintln\(.*;$/gm),
  '}',
].join('\n')
writeFileSync('semantic/stdio.blood', 'namespace semantic\n\npub fn stdio() -> str { ' + JSON.stringify(source) + ' }\n')
