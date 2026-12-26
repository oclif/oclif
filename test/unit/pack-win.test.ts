import {Config} from '@oclif/core'
import {expect} from 'chai'
import fs from 'fs-extra'
import {rejects} from 'node:assert/strict'
import childProcess from 'node:child_process'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {restore, stub} from 'sinon'

import PackWin from '../../src/commands/pack/win'
import * as tarballs from '../../src/tarballs/build'

describe('pack win', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'oclif-pack-win-'))
  })

  afterEach(async () => {
    restore()
    await rm(root, {force: true, recursive: true})
  })

  it('reports the compiler failure before moving the installer', async () => {
    await writeFile(path.join(root, 'package.json'), JSON.stringify({name: 'example', version: '1.0.0'}))
    const command = new PackWin(
      ['--root', root, '--targets', 'win32-x64', '--sha', '1234567'],
      await Config.load(__dirname),
    )
    stub(command as unknown as {checkForNSIS(): Promise<void>}, 'checkForNSIS').resolves()
    stub(tarballs, 'build').resolves()
    const move = stub(fs, 'move').resolves()
    const compiler = new childProcess.ChildProcess()
    stub(compiler, 'exitCode').value(7)
    stub(childProcess, 'spawn').callsFake(() => {
      setImmediate(() => {
        compiler.emit('close', 7, null)
      })
      return compiler
    })

    await rejects(command.run(), {message: 'makensis failed with exit code 7', oclif: {exit: 7}})
    expect(move.callCount).to.equal(1)
  })

  it('writes working Node command lines for aliases and additional CLIs', async () => {
    await writeFile(
      path.join(root, 'package.json'),
      JSON.stringify({
        name: 'example',
        oclif: {binAliases: ['alias'], update: {node: {options: ['--no-warnings']}}},
        version: '1.0.0',
      }),
    )
    const command = new PackWin(
      ['--root', root, '--targets', 'win32-x64', '--sha', '1234567', '--additional-cli', 'extra'],
      await Config.load(__dirname),
    )
    stub(command as unknown as {checkForNSIS(): Promise<void>}, 'checkForNSIS').resolves()
    stub(tarballs, 'build').resolves()
    const stopBeforePackaging = new Error('launcher scripts written')
    stub(fs, 'move').rejects(stopBeforePackaging)

    await rejects(command.run(), stopBeforePackaging)

    const bin = path.join(root, 'tmp', 'windows-x64-installer', 'bin')
    const nodeArgs = async (name: string) => {
      const script = await readFile(path.join(bin, name), 'utf8')
      return script.split('node.exe"', 2)[1]?.split(' %*', 1)[0].trim()
    }

    expect(await Promise.all([nodeArgs('alias.cmd'), nodeArgs('extra.cmd')])).to.deep.equal([
      String.raw`--no-warnings "%~dp0\..\client\bin\run"`,
      String.raw`"%~dp0\..\client\extra\bin\run"`,
    ])
  })
})
