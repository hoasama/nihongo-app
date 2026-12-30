import { useSpeak as useCoreSpeak } from "@nihongo/core/shared/useSpeak";
import { settings } from "./settings";

/** Đọc bằng giọng và tốc độ trong Cài đặt; `rate` thì dùng đúng tốc độ đó. */
export function useSpeak() {
  const { speak } = useCoreSpeak();
  return {
    speak: (text: string, { rate = Number(settings.ttsRate) }: { rate?: number } = {}) =>
      speak(text, { rate, voiceURI: settings.ttsVoiceURI || undefined }),
  };
}
