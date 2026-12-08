export type MediaAccessErrorReason =
  | 'PERMISSION_DENIED'
  | 'DEVICE_BUSY'
  | 'NOT_FOUND'
  | 'OVERCONSTRAINED'
  | 'UNKNOWN';

export class MediaAccessError extends Error {
  readonly reason: MediaAccessErrorReason;

  constructor(reason: MediaAccessErrorReason, message: string) {
    super(message);
    this.name = 'MediaAccessError';
    this.reason = reason;
  }
}

function classifyGetUserMediaError(err: unknown): MediaAccessError {
  const name = err instanceof DOMException ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new MediaAccessError('PERMISSION_DENIED', 'Camera/microphone permission was denied.');
    case 'NotReadableError':
    case 'TrackStartError':
      return new MediaAccessError('DEVICE_BUSY', 'Camera or microphone is already in use by another app or tab.');
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return new MediaAccessError('NOT_FOUND', 'No camera/microphone was found on this device.');
    case 'OverconstrainedError':
      return new MediaAccessError('OVERCONSTRAINED', 'No camera/microphone matches the requested constraints.');
    default:
      return new MediaAccessError('UNKNOWN', err instanceof Error ? err.message : 'Unknown media device error.');
  }
}

/** Wraps getUserMedia/enumerateDevices with normalized, user-facing error
 * classification, so hooks/components never have to branch on raw
 * DOMException names themselves. */
export class MediaDeviceManager {
  private activeStream: MediaStream | null = null;

  async getUserMedia(constraints: MediaStreamConstraints = { video: true, audio: true }): Promise<MediaStream> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.activeStream = stream;
      return stream;
    } catch (err) {
      throw classifyGetUserMediaError(err);
    }
  }

  async listVideoInputs(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'videoinput');
  }

  async listAudioInputs(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }

  stopAll(): void {
    this.activeStream?.getTracks().forEach((track) => track.stop());
    this.activeStream = null;
  }

  get stream(): MediaStream | null {
    return this.activeStream;
  }
}
