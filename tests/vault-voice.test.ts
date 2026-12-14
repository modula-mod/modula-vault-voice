import {afterEach, describe, expect, it, vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {validateModulaModuleManifest} from '@modula/module-validator'
import {BrowserMediaRecorderAdapter, VaultVoiceService, type MediaCaptureAdapter, type SavedRecording} from '../src/index.js'

const root = new URL('..', import.meta.url).pathname
const recording: SavedRecording = {id: 'recording-1', noteId: 'note-1', mimeType: 'audio/webm', durationMs: 1000, bytes: new Blob(['audio']), createdAt: '2026-08-24T00:00:00.000Z'}
const capture: MediaCaptureAdapter = {platform: 'web', isSupported: () => true, start: async () => undefined, stop: async () => recording}

describe('Vault Voice service', () => {
  it('records and attaches through a platform adapter without requiring a network', async () => {
    const service = new VaultVoiceService(capture, undefined, () => false)
    await service.startRecording()
    await expect(service.stopAndAttach('note-1')).resolves.toEqual(recording)
  })

  it('retains a recording and reports offline transcription honestly', async () => {
    await expect(new VaultVoiceService(capture, undefined, () => false).transcribe(recording)).rejects.toMatchObject({code: 'WAITING_FOR_CONNECTION'})
  })

  it('reports a missing transcription provider honestly', async () => {
    await expect(new VaultVoiceService(capture).transcribe(recording)).rejects.toMatchObject({code: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE'})
  })

  it('uses a real configured provider contract', async () => {
    const provider = {providerId: 'test-transcriber', transcribe: async () => ({text: 'Project Atlas transcript'})}
    await expect(new VaultVoiceService(capture, provider).transcribe(recording)).resolves.toEqual({text: 'Project Atlas transcript'})
  })
})

describe('Vault Voice Standard 2.1 manifest', () => {
  it('validates and contributes only declared Vault Notes contracts', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'modula.module.json'), 'utf8'))
    const result = validateModulaModuleManifest(manifest)
    expect(result.valid, result.issues.map(issue => `${issue.code} ${issue.path}`).join('\n')).toBe(true)
    expect(manifest.extensionProduct.kind).toBe('addon')
    expect(manifest.extensionProduct.targets[0].productId).toBe('digital.modula.vault-notes')
    expect(manifest.permissions.map((item: {id: string}) => item.id)).not.toContain('notes.delete')
  })
})

describe('empty recordings', () => {
  it('refuses to send an empty recording to any provider', async () => {
    const empty = {...recording, bytes: new Blob([])}
    await expect(new VaultVoiceService(capture).transcribe(empty)).rejects.toMatchObject({code: 'INVALID_STATE'})
  })
})

describe('BrowserMediaRecorderAdapter microphone lifecycle', () => {
  const recorders: FakeMediaRecorder[] = []
  class FakeMediaRecorder {
    state = 'inactive'
    mimeType = 'audio/webm'
    constructor() { recorders.push(this) }
    addEventListener() {}
    start() { this.state = 'recording' }
    stop() { this.state = 'inactive' }
  }
  function fakeStream() {
    const track = {stopped: false, stop() { track.stopped = true }}
    return {track, getTracks: () => [track]}
  }
  function install(getUserMedia: () => Promise<unknown>) {
    vi.stubGlobal('navigator', {mediaDevices: {getUserMedia}})
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
  }
  afterEach(() => { vi.unstubAllGlobals(); recorders.length = 0 })

  it('two concurrent starts create exactly one microphone stream', async () => {
    const stream = fakeStream()
    let calls = 0
    let grant: (value: unknown) => void = () => undefined
    install(() => { calls++; return new Promise(resolve => { grant = resolve }) })
    const adapter = new BrowserMediaRecorderAdapter()
    const first = adapter.start()
    // The second start arrives while the permission request is still
    // in flight, before any recorder exists to check.
    await expect(adapter.start()).rejects.toMatchObject({code: 'INVALID_STATE'})
    grant(stream)
    await first
    expect(calls).toBe(1)
    expect(recorders).toHaveLength(1)
    adapter.cancel()
    expect(stream.track.stopped).toBe(true)
  })

  it('cancel during a pending permission request never switches the microphone on', async () => {
    const stream = fakeStream()
    let grant: (value: unknown) => void = () => undefined
    install(() => new Promise(resolve => { grant = resolve }))
    const adapter = new BrowserMediaRecorderAdapter()
    const pending = adapter.start()
    adapter.cancel()
    grant(stream)
    await expect(pending).rejects.toMatchObject({code: 'INVALID_STATE'})
    expect(stream.track.stopped).toBe(true)
    expect(recorders).toHaveLength(0)
  })

  it('a refused permission request does not wedge later starts', async () => {
    let calls = 0
    install(async () => { calls++; if (calls === 1) throw new Error('denied'); return fakeStream() })
    const adapter = new BrowserMediaRecorderAdapter()
    await expect(adapter.start()).rejects.toThrow('denied')
    await adapter.start()
    expect(calls).toBe(2)
    expect(recorders).toHaveLength(1)
    adapter.cancel()
  })
})
