import { useEffect, useRef, useState } from "react";

/** Counts from the old value to the new one, unless the device asks for less motion. */
export default function CountUp({ value, format }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);

  useEffect(() => {
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame;
    const step = (now) => {
      const progress = Math.min(1, (now - start) / 600);
      const current = begin + (value - begin) * (1 - (1 - progress) ** 3);
      from.current = current;
      setShown(progress < 1 ? current : value);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return format(shown);
}
