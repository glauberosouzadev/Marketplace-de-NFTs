import { spawn, spawnSync } from 'node:child_process'
import { cpus, platform, release, totalmem } from 'node:os'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { extractRun, formatMarkdown, summarizeRuns } from './lighthouse-summary.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const config = JSON.parse(readFileSync(join(root, 'lighthouse/config.json'), 'utf8'))

function argValue(name) {
  const prefix = `--${name}=`
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length)
}

const baseUrlArg = argValue('url') ?? process.env.BASE_URL
const only = (name) => argValue(name)?.split(',')
const pages = config.pages.filter((p) => !only('pages') || only('pages').includes(p.name))
const profiles = config.profiles.filter(
  (p) => !only('profiles') || only('profiles').includes(p.name),
)
const runs = Number(argValue('runs') ?? config.runs)

function validateArgs() {
  if (!Number.isInteger(runs) || runs <= 0)
    throw new Error(`--runs invalido: "${argValue('runs') ?? config.runs}" (esperado inteiro > 0)`)
  if (pages.length === 0)
    throw new Error(
      `--pages nao casou com nada (disponiveis: ${config.pages.map((p) => p.name).join(', ')})`,
    )
  if (profiles.length === 0)
    throw new Error(
      `--profiles nao casou com nada (disponiveis: ${config.profiles.map((p) => p.name).join(', ')})`,
    )
}

const date = new Date().toISOString().slice(0, 10)
const lighthouseBin = join(root, 'node_modules/.bin/lighthouse')

async function startPreview() {
  const port = config.previewPort
  const child = spawn(
    join(root, 'node_modules/.bin/vite'),
    ['preview', '--port', String(port), '--strictPort'],
    { cwd: root, stdio: 'ignore' },
  )
  const url = `http://localhost:${port}`
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error('vite preview encerrou antes de ficar pronto')
    try {
      if ((await fetch(url)).ok) return { url, child }
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  child.kill()
  throw new Error('vite preview nao respondeu a tempo')
}

function runLighthouse(url, outputPath, profile) {
  const result = spawnSync(
    lighthouseBin,
    [
      url,
      '--output=html',
      '--output=json',
      `--output-path=${outputPath}`,
      `--chrome-flags=${config.chromeFlags}`,
      '--quiet',
      ...profile.flags,
    ],
    {
      cwd: root,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, CHROME_PATH: chromium.executablePath() },
    },
  )
  if (result.status !== 0) throw new Error(`lighthouse falhou em ${url} (${profile.name})`)
  return JSON.parse(readFileSync(`${outputPath}.report.json`, 'utf8'))
}

function toolVersion(cmd) {
  return spawnSync(cmd, ['--version'], { encoding: 'utf8' }).stdout.trim()
}

async function main() {
  validateArgs()
  const preview = baseUrlArg ? null : await startPreview()
  const baseUrl = baseUrlArg ?? preview.url
  const stopPreview = () => preview?.child.kill()
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      stopPreview()
      process.exit(1)
    })
  }
  try {
    const reportsDir = join(root, 'lighthouse/reports', date)
    mkdirSync(reportsDir, { recursive: true })
    const rows = []
    let lighthouseVersion = ''
    let chromiumVersion = ''
    for (const page of pages) {
      for (const profile of profiles) {
        const collected = []
        for (let n = 1; n <= runs; n++) {
          const outputPath = join(reportsDir, `${page.name}-${profile.name}-${n}`)
          const report = runLighthouse(new URL(page.path, baseUrl).href, outputPath, profile)
          lighthouseVersion = report.lighthouseVersion
          chromiumVersion = report.environment?.hostUserAgent ?? chromiumVersion
          collected.push(extractRun(report))
        }
        rows.push({
          page: page.name,
          profile: profile.name,
          summary: summarizeRuns(collected, config.targets),
        })
      }
    }
    const cpu = cpus()
    const versions = {
      Lighthouse: lighthouseVersion,
      Chromium: chromiumVersion,
      Node: process.version,
      SO: `${platform()} ${release()}`,
    }
    const environment = {
      CPU: `${cpu[0]?.model ?? 'desconhecida'} x${cpu.length}`,
      Memoria: `${Math.round(totalmem() / 1024 ** 3)} GB`,
      'Rede/throttling': 'padrao do Lighthouse (simulate; mobile 4x CPU, 4G lento; desktop preset)',
      URL: baseUrl,
      npm: toolVersion('npm'),
    }
    const summary = {
      date,
      targets: config.targets,
      versions,
      environment,
      runsPerCombination: runs,
      rows,
    }
    writeFileSync(join(root, 'lighthouse/summary.json'), `${JSON.stringify(summary, null, 2)}\n`)
    writeFileSync(
      join(root, 'lighthouse/summary.md'),
      formatMarkdown({ date, versions, environment, targets: config.targets, rows }),
    )
  } finally {
    stopPreview()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
