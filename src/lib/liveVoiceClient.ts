import type { DifficultyTier, LanguageCode } from '../types/domain';

export interface LiveVoiceStartConfig {
  categoryLabel: string;
  courseName: string;
  language: LanguageCode;
  difficulty: DifficultyTier;
  personaLabel: string;
  personaTrait: string;
  studentName: string;
  voiceName: string;
  maxTurns: number;
}

export interface LiveVoiceCallbacks {
  onReady: () => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onTurnComplete: () => void;
  onInterrupted: () => void;
  onMicLevel: (level: number) => void;
  onOutputLevel: (level: number) => void;
  onSpeakingChange: (isSpeaking: boolean) => void;
  onError: (message: string) => void;
  onClosed: () => void;
}

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.round(input.length / ratio);
  const output = new Float32Array(outputLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < output.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    output[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return output;
}

function floatToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return float32;
}

function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) sumSq += samples[i] * samples[i];
  return Math.min(1, Math.sqrt(sumSq / samples.length) * 3.5);
}

export class LiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private muted = false;
  private isDisposed = false;
  private speakingDecayTimer: number | null = null;
  private callbacks: LiveVoiceCallbacks;

  constructor(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.callbacks.onMicLevel(0);
  }

  public updateContext(patch: { language?: LanguageCode; difficulty?: DifficultyTier }): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'updateContext', ...patch }));
    }
  }

  public async start(config: LiveVoiceStartConfig): Promise<void> {
    this.isDisposed = false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.callbacks.onError(
        'Microphone access was denied. Please allow microphone permission in your browser.'
      );
      return;
    }

    if (this.isDisposed) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    this.mediaStream = stream;
    const inputCtx = new AudioContext({ sampleRate: 16000 });
    const outputCtx = new AudioContext({ sampleRate: 24000 });
    await inputCtx.resume().catch(() => {});
    await outputCtx.resume().catch(() => {});
    this.inputCtx = inputCtx;
    this.outputCtx = outputCtx;
    this.nextStartTime = outputCtx.currentTime;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
    this.ws = ws;

    ws.onopen = () => {
      if (!this.isDisposed) ws.send(JSON.stringify({ type: 'start', config }));
    };

    ws.onmessage = (event) => {
      if (this.isDisposed) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      switch (msg.type) {
        case 'ready':
          this.attachMicrophonePipeline();
          this.callbacks.onReady();
          break;
        case 'audio':
          if (typeof msg.data === 'string') this.playOutputChunk(msg.data);
          break;
        case 'inputTranscript':
          if (typeof msg.text === 'string') this.callbacks.onInputTranscript(msg.text);
          break;
        case 'outputTranscript':
          if (typeof msg.text === 'string') this.callbacks.onOutputTranscript(msg.text);
          break;
        case 'interrupted':
          this.clearOutputQueue();
          this.callbacks.onInterrupted();
          break;
        case 'turnComplete':
          this.callbacks.onTurnComplete();
          break;
        case 'error':
          this.callbacks.onError(
            typeof msg.message === 'string' ? msg.message : 'Voice session error occurred.'
          );
          break;
        case 'closed':
          this.callbacks.onClosed();
          break;
      }
    };

    ws.onerror = () => {
      if (!this.isDisposed) {
        this.callbacks.onError('Could not establish a real-time voice connection to the server.');
      }
    };
    ws.onclose = () => {
      if (!this.isDisposed) this.callbacks.onClosed();
    };
  }

  private attachMicrophonePipeline(): void {
    if (!this.inputCtx || !this.mediaStream || this.processor) return;
    const source = this.inputCtx.createMediaStreamSource(this.mediaStream);
    const processor = this.inputCtx.createScriptProcessor(4096, 1, 1);
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (e) => {
      if (this.isDisposed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (this.muted) {
        this.callbacks.onMicLevel(0);
        return;
      }
      const rawSamples = e.inputBuffer.getChannelData(0);
      const resampled = downsampleTo16k(rawSamples, this.inputCtx?.sampleRate ?? 16000);
      this.callbacks.onMicLevel(computeRms(resampled));
      this.ws.send(JSON.stringify({ type: 'audio', data: floatToPcm16Base64(resampled) }));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);
    this.sourceNode = source;
    this.processor = processor;
  }

  private playOutputChunk(base64Pcm: string): void {
    const ctx = this.outputCtx;
    if (!ctx || this.isDisposed) return;
    const float32 = base64Pcm16ToFloat32(base64Pcm);
    if (float32.length === 0) return;

    this.callbacks.onOutputLevel(computeRms(float32));
    this.callbacks.onSpeakingChange(true);

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        if (this.speakingDecayTimer) window.clearTimeout(this.speakingDecayTimer);
        this.speakingDecayTimer = window.setTimeout(() => {
          if (this.activeSources.size === 0) {
            this.callbacks.onOutputLevel(0);
            this.callbacks.onSpeakingChange(false);
          }
        }, 160);
      }
    };
    source.start(startAt);
  }

  private clearOutputQueue(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // Ignore
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) this.nextStartTime = this.outputCtx.currentTime;
    this.callbacks.onOutputLevel(0);
    this.callbacks.onSpeakingChange(false);
  }

  public stop(): void {
    this.isDisposed = true;
    if (this.speakingDecayTimer) {
      window.clearTimeout(this.speakingDecayTimer);
      this.speakingDecayTimer = null;
    }
    this.clearOutputQueue();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'stop' }));
        }
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    this.callbacks.onMicLevel(0);
    this.callbacks.onOutputLevel(0);
    this.callbacks.onSpeakingChange(false);
  }
}
