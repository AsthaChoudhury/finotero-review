import { useEffect, useState, type FC } from 'react';

type Listener = (msg: string | null) => void;
let listener: Listener | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

export function showToast(message: string, ms = 3200) {
  if (timer) clearTimeout(timer);
  listener?.(message);
  timer = setTimeout(() => listener?.(null), ms);
}

export const Toast: FC = () => {
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    listener = setMsg;
    return () => { listener = null; };
  }, []);

  if (!msg) return null;
  return (
    <div className="toast">
      <span>{msg}</span>
    </div>
  );
};
