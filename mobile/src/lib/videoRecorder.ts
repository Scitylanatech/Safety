// Native apps record SOS audio with expo-audio for now (video needs the camera on screen there).
export type VideoSession = { ext: 'mp4' | 'webm'; mime: string; recordChunk: (ms: number, keepGoing: () => boolean) => Promise<string>; stop: () => void };
export const startVideo = async (): Promise<VideoSession | null> => null;
