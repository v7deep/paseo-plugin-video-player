export const VIDEO_EXTENSIONS = ["mp4", "m4v", "webm", "mov", "ogv"] as const;
export const AUDIO_EXTENSIONS = ["mp3", "wav", "flac", "aac", "m4a", "ogg"] as const;
export const MEDIA_EXTENSIONS = [...VIDEO_EXTENSIONS, ...AUDIO_EXTENSIONS];

export function isAudio(extension: string): boolean {
  return AUDIO_EXTENSIONS.some((ext) => ext === extension.toLowerCase());
}
