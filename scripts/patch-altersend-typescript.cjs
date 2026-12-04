const fs = require('node:fs')
const path = require('node:path')

for (const relative of [
  'vendor/altersend/packages/drive/tsconfig.json',
  'vendor/altersend/packages/core/tsconfig.json'
]) {
  const file = path.resolve(__dirname, '..', relative)
  const config = JSON.parse(fs.readFileSync(file, 'utf8'))
  config.compilerOptions = config.compilerOptions || {}
  config.compilerOptions.ignoreDeprecations = '6.0'
  if (relative.endsWith('/core/tsconfig.json')) {
    config.compilerOptions.lib = ['ESNext', 'DOM']
    config.compilerOptions.types = ['node']
  }
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
  console.log('Applied TypeScript 6 compatibility setting:', relative)
}
