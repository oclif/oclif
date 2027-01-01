import {runCommand} from '@oclif/test'
import {expect} from 'chai'
import {renderFile} from 'ejs'
import path from 'node:path'

const templatesDir = path.join(__dirname, '../../templates')

async function renderTemplate(relPath: string, data: Record<string, unknown>): Promise<string> {
  return new Promise((resolve, reject) => {
    renderFile(path.join(templatesDir, relPath), data, (err, str) => {
      if (err) {
        reject(err)
        return
      }

      resolve(str)
    })
  })
}

describe('generate bun support', () => {
  it('accepts --package-manager bun with --dry-run', async () => {
    const {error, stdout} = await runCommand('generate my-bun-cli --yes --package-manager bun --dry-run')
    expect(error).to.be.undefined
    expect(stdout).to.contain('Select a package manager bun')
    expect(stdout).to.contain('[DRY RUN] Created my-bun-cli')
  })

  it('rejects unsupported package managers', async () => {
    const {error} = await runCommand('generate my-cli --yes --package-manager invalid-pm --dry-run')
    expect(error?.message).to.contain('Expected --package-manager=invalid-pm to be one of: npm, yarn, pnpm, bun')
  })

  it('renders bun shebangs and commands for ESM bin templates', async () => {
    const esmDev = await renderTemplate('cli/esm/bin/dev.js.ejs', {packageManager: 'bun'})
    const esmRun = await renderTemplate('cli/esm/bin/run.js.ejs', {packageManager: 'bun'})
    const esmDevCmd = await renderTemplate('cli/esm/bin/dev.cmd.ejs', {packageManager: 'bun'})
    const esmRunCmd = await renderTemplate('cli/esm/bin/run.cmd.ejs', {packageManager: 'bun'})

    expect(esmDev).to.contain('#!/usr/bin/env bun')
    expect(esmDev).to.not.contain('ts-node/esm')
    expect(esmRun).to.contain('#!/usr/bin/env bun')
    expect(esmDevCmd).to.contain(String.raw`bun "%~dp0\dev" %*`)
    expect(esmRunCmd).to.contain(String.raw`bun "%~dp0\run" %*`)
  })

  it('renders bun shebangs and commands for CommonJS bin templates', async () => {
    const cjsDev = await renderTemplate('cli/commonjs/bin/dev.js.ejs', {packageManager: 'bun'})
    const cjsRun = await renderTemplate('cli/commonjs/bin/run.js.ejs', {packageManager: 'bun'})
    const cjsDevCmd = await renderTemplate('cli/commonjs/bin/dev.cmd.ejs', {packageManager: 'bun'})
    const cjsRunCmd = await renderTemplate('cli/commonjs/bin/run.cmd.ejs', {packageManager: 'bun'})

    expect(cjsDev).to.contain('#!/usr/bin/env bun')
    expect(cjsRun).to.contain('#!/usr/bin/env bun')
    expect(cjsDevCmd).to.contain(String.raw`bun "%~dp0\dev" %*`)
    expect(cjsRunCmd).to.contain(String.raw`bun "%~dp0\run" %*`)
  })

  it('preserves node shebangs for non-bun package managers', async () => {
    const esmDev = await renderTemplate('cli/esm/bin/dev.js.ejs', {packageManager: 'npm'})
    const esmRun = await renderTemplate('cli/esm/bin/run.js.ejs', {packageManager: 'npm'})

    expect(esmDev).to.contain('#!/usr/bin/env -S node --loader ts-node/esm')
    expect(esmRun).to.contain('#!/usr/bin/env node')
  })

  it('renders bun setup in test workflow template', async () => {
    const workflow = await renderTemplate('cli/shared/.github/workflows/test.yml.ejs', {
      exec: 'bunx',
      install: 'bun install',
      packageManager: 'bun',
      run: 'bun run',
    })

    expect(workflow).to.contain('oven-sh/setup-bun@v2')
    expect(workflow).to.not.contain('cache: bun')
    expect(workflow).to.contain('bun install')
    expect(workflow).to.contain('bun run build')
    expect(workflow).to.contain('bun run test')
  })
})
