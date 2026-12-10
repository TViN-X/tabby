import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const distIndex = path.join(rootDir, 'dist', 'index.js')
if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.js not found. Run "npm run build" first.')
}

const targets = []
if (process.env.LOCALAPPDATA) {
    targets.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'Tabby', 'resources', 'builtin-plugins', 'tabby-vnc'))
}
targets.push(path.resolve(rootDir, '..', 'extra-builtin-plugins', 'tabby-vnc'))

for (const targetDir of targets) {
    const distDir = path.join(targetDir, 'dist')
    fs.mkdirSync(distDir, { recursive: true })
    fs.copyFileSync(path.join(rootDir, 'package.json'), path.join(targetDir, 'package.json'))
    fs.copyFileSync(distIndex, path.join(distDir, 'index.js'))

    const vendorSrc = path.join(rootDir, 'vendor')
    if (fs.existsSync(vendorSrc)) {
        const vendorDst = path.join(targetDir, 'vendor')
        fs.mkdirSync(vendorDst, { recursive: true })
        for (const entry of fs.readdirSync(vendorSrc)) {
            fs.copyFileSync(path.join(vendorSrc, entry), path.join(vendorDst, entry))
        }
    }

    console.log(`Installed tabby-vnc to ${targetDir}`)
}
