import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import cli from '@tauri-apps/cli'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)

// Cargo 决定缓存目录和可执行文件名，bin 只放可运行的成品。
async function publishWindows(profile) {
  const metadata = JSON.parse(
    execFileSync('cargo', ['metadata', '--no-deps', '--format-version', '1', '--locked'], {
      cwd: join(root, 'src-tauri'),
      encoding: 'utf8',
    }),
  )
  const app = metadata.packages.find((pkg) => pkg.name === 'q-to-fool')
  const executable = app.targets.find((target) => target.kind.includes('bin')).name + '.exe'
  const source = join(metadata.target_directory, profile, executable)
  const folder = join(root, 'bin', 'windows', profile)
  const output = join(folder, executable)
  const staging = output + '.' + process.pid + '.tmp'
  await mkdir(folder, { recursive: true })
  try {
    await copyFile(source, staging)
    await rename(staging, output)
  } catch (error) {
    if (['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) {
      throw new Error('无法更新 ' + output + '，请关闭运行中的程序并检查目录权限。', {
        cause: error,
      })
    }
    throw error
  } finally {
    await rm(staging, { force: true })
  }
  console.log('Windows 成品  ' + output)
}

await cli.run(args, 'npm run tauri')
// 非默认目标、帮助和自定义 Cargo 参数交给 Tauri，避免复制上次构建的文件。
const nativeBuild =
  args[0] === 'build' &&
  args.slice(1).every((arg) => ['-d', '--debug', '--no-bundle', '-v', '--verbose'].includes(arg))
if (process.platform === 'win32' && nativeBuild) {
  await publishWindows(args.includes('--debug') || args.includes('-d') ? 'debug' : 'release')
}
