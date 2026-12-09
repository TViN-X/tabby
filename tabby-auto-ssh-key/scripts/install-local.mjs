import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const appData = process.env.APPDATA
if (!appData) {
    throw new Error('APPDATA environment variable is not set')
}

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
const distIndex = path.join(rootDir, 'dist', 'index.js')
if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.js not found. Run "npm run build" first.')
}

const tabbyPluginsDir = path.join(appData, 'tabby', 'plugins')
const targetDir = path.join(tabbyPluginsDir, 'node_modules', pkg.name)
const targetDistDir = path.join(targetDir, 'dist')

fs.mkdirSync(targetDistDir, { recursive: true })
fs.copyFileSync(path.join(rootDir, 'package.json'), path.join(targetDir, 'package.json'))
fs.copyFileSync(distIndex, path.join(targetDistDir, 'index.js'))

const distMap = path.join(rootDir, 'dist', 'index.js.map')
if (fs.existsSync(distMap)) {
    fs.copyFileSync(distMap, path.join(targetDistDir, 'index.js.map'))
}

const pluginsPkgPath = path.join(tabbyPluginsDir, 'package.json')
let pluginsPkg = { dependencies: {} }
if (fs.existsSync(pluginsPkgPath)) {
    pluginsPkg = JSON.parse(fs.readFileSync(pluginsPkgPath, 'utf8'))
}
if (!pluginsPkg.dependencies || typeof pluginsPkg.dependencies !== 'object') {
    pluginsPkg.dependencies = {}
}
pluginsPkg.dependencies[pkg.name] = '^1.0.0'
fs.writeFileSync(pluginsPkgPath, JSON.stringify(pluginsPkg, null, 2) + '\n', 'utf8')

console.log(`Installed ${pkg.name}@${pkg.version} to ${targetDir}`)
console.log(`Updated ${pluginsPkgPath}`)
