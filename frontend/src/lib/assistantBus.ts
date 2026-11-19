type Listener = () => void;
let listener: Listener | null = null;

export function openAssistant() {
  listener?.();
}

export function setAssistantOpener(fn: Listener | null) {
  listener = fn;
}
