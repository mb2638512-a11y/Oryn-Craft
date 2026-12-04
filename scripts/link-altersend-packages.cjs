const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const scope = path.join(root, 'node_modules', '@altersend')
fs.mkdirSync(scope, { recursive: true })

for (const name of ['core', 'drive']) {
  const target = path.join(root, 'vendor', 'altersend', 'packages', name)
  const link = path.join(scope, name)
  if (!fs.existsSync(target)) throw new Error(`Missing pinned AlterSend package: ${target}`)
  if (fs.existsSync(link)) {
    const stat = fs.lstatSync(link)
    if (stat.isSymbolicLink()) fs.unlinkSync(link)
    else fs.rmSync(link, { recursive: true, force: true })
  }
  fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir')
  console.log(`Linked @altersend/${name} -> ${path.relative(root, target)}`)
}
