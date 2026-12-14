export const VAULT_VOICE_PRODUCT_ID = 'digital.modula.vault-notes.voice' as const
export const VAULT_VOICE_VERSION = '0.4.0' as const
export const VAULT_VOICE_TARGET_PRODUCT_ID = 'digital.modula.vault-notes' as const

export type RecordingState = 'IDLE' | 'RECORDING' | 'SAVED' | 'FAILED'
export type TranscriptionState = 'QUEUED' | 'WAITING_FOR_CONNECTION' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'

export type SavedRecording = {
  id: string
  noteId: string
  mimeType: string
  durationMs: number
  bytes: Blob
  createdAt: string
}

export interface MediaCaptureAdapter {
  readonly platform: 'web' | 'ios' | 'android'
  isSupported(): boolean
  start(): Promise<void>
  stop(noteId: string): Promise<SavedRecording>
}

export interface TranscriptionProvider {
  readonly providerId: string
  transcribe(recording: SavedRecording): Promise<{text: string; language?: string}>
}

export class VaultVoiceError extends Error {
  constructor(readonly code: 'CAPTURE_UNSUPPORTED' | 'CAPTURE_FAILED' | 'TRANSCRIPTION_PROVIDER_UNAVAILABLE' | 'WAITING_FOR_CONNECTION' | 'INVALID_STATE', message: string) {
    super(message)
    this.name = 'VaultVoiceError'
  }
}

export class BrowserMediaRecorderAdapter implements MediaCaptureAdapter {
  readonly platform = 'web' as const
  private recorder?: MediaRecorder
  private stream?: MediaStream
  private chunks: Blob[] = []
  private startedAt = 0
  private starting = false
  private stopping = false
  private startGeneration = 0

  isSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined'
  }

  async start() {
    if (!this.isSupported()) throw new VaultVoiceError('CAPTURE_UNSUPPORTED', 'Audio capture is unavailable on this platform')
    // A second start used to overwrite this.stream, leaking the first
    // microphone stream with no way to stop it. The guard is claimed
    // synchronously, before getUserMedia yields: checking the recorder
    // alone lets two concurrent starts both pass, because neither has
    // a recorder yet while the permission request is in flight.
    // The same applies while a stop is in flight: recorder.stop()
    // makes the old recorder inactive immediately, but its stop event
    // arrives later, so without the stopping guard a start in that
    // window would install a new stream that the old stop then clears
    // and releases. Overlapping transitions are refused, not queued,
    // matching the concurrent-start contract above.
    if (this.starting || this.stopping || (this.recorder && this.recorder.state !== 'inactive')) throw new VaultVoiceError('INVALID_STATE', 'A recording is already active')
    // An inactive recorder can still hold a live stream (for example
    // after a capture error); release it rather than overwriting it.
    this.releaseMicrophone()
    this.starting = true
    const generation = this.startGeneration
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true})
      if (generation !== this.startGeneration) {
        // cancel() ran while permission was pending: the microphone
        // the user already dismissed must not switch on now.
        stream.getTracks().forEach(track => track.stop())
        throw new VaultVoiceError('INVALID_STATE', 'Recording was cancelled')
      }
      try {
        this.stream = stream
        // Capture this recording's own chunk list: a late dataavailable
        // from an old recorder must never land in a newer recording.
        const chunks: Blob[] = []
        this.chunks = chunks
        this.recorder = new MediaRecorder(stream)
        this.recorder.addEventListener('dataavailable', event => {
          if (event.data.size) chunks.push(event.data)
        })
        this.startedAt = Date.now()
        this.recorder.start()
      } catch (error) {
        this.releaseMicrophone()
        throw error
      }
    } finally {
      this.starting = false
    }
  }

  /** Discard an active recording and always release the microphone. */
  cancel() {
    this.startGeneration++
    try { if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop() } catch { /* already stopped */ }
    this.chunks = []
    this.releaseMicrophone()
  }

  private releaseMicrophone() {
    this.stream?.getTracks().forEach(track => track.stop())
    this.stream = undefined
    this.recorder = undefined
  }

  async stop(noteId: string) {
    // Claimed synchronously, before recorder.stop() yields to the
    // asynchronous stop event: a concurrent stop, or a start while the
    // event is still in flight, is refused instead of racing the old
    // recording's teardown.
    if (this.stopping) throw new VaultVoiceError('INVALID_STATE', 'A recording is already stopping')
    const recorder = this.recorder
    if (!recorder || recorder.state === 'inactive') throw new VaultVoiceError('INVALID_STATE', 'No recording is active')
    this.stopping = true
    const chunks = this.chunks
    const startedAt = this.startedAt
    const generation = this.startGeneration
    try {
      try {
        await new Promise<void>((resolve, reject) => {
          recorder.addEventListener('stop', () => resolve(), {once: true})
          recorder.addEventListener('error', () => reject(new VaultVoiceError('CAPTURE_FAILED', 'Audio recording failed')), {once: true})
          recorder.stop()
        })
      } catch (error) {
        // The microphone must go off on failure too, not only on success.
        // Identity-checked so an old recorder can never release a newer
        // recording's stream.
        if (this.recorder === recorder) {
          this.chunks = []
          this.releaseMicrophone()
        }
        throw error
      }
      if (generation !== this.startGeneration) {
        // cancel() ran while the stop event was in flight: it already
        // discarded the recording and released the microphone, so this
        // stop saves nothing and touches no current fields.
        throw new VaultVoiceError('INVALID_STATE', 'Recording was cancelled')
      }
      const mimeType = recorder.mimeType || 'audio/webm'
      const saved = {id: crypto.randomUUID(), noteId, mimeType, durationMs: Math.max(0, Date.now() - startedAt), bytes: new Blob(chunks, {type: mimeType}), createdAt: new Date().toISOString()}
      if (this.recorder === recorder) {
        this.chunks = []
        this.releaseMicrophone()
      }
      return saved
    } finally {
      this.stopping = false
    }
  }
}

export class VaultVoiceService {
  constructor(private readonly capture: MediaCaptureAdapter, private readonly transcription?: TranscriptionProvider, private readonly online: () => boolean = () => true) {}

  startRecording() {
    return this.capture.start()
  }

  stopAndAttach(noteId: string) {
    if (!noteId.trim()) throw new VaultVoiceError('INVALID_STATE', 'A note ID is required')
    return this.capture.stop(noteId)
  }

  async transcribe(recording: SavedRecording) {
    if (!recording.bytes || recording.bytes.size === 0) throw new VaultVoiceError('INVALID_STATE', 'The recording is empty')
    if (!this.online()) throw new VaultVoiceError('WAITING_FOR_CONNECTION', 'Recording saved. Transcription waiting for connection.')
    if (!this.transcription) throw new VaultVoiceError('TRANSCRIPTION_PROVIDER_UNAVAILABLE', 'Transcription provider unavailable')
    return this.transcription.transcribe(recording)
  }
}
