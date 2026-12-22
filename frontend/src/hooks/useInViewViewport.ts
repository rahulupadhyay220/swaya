import { useEffect, useRef, useState } from 'react';

interface UseInViewViewportOptions {
  rootMargin?: string;
  threshold?: number | number[];
  once?: boolean;
}

export function useInViewViewport<T extends HTMLElement = HTMLDivElement>({
  rootMargin = '0px',
  threshold = 0.5,
  once = false,
}: UseInViewViewportOptions = {}) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setInView(true);
          if (once) observer.unobserve(node);
        } else if (!once) {
          setInView(false);
        }
      },
      { rootMargin, threshold }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin, threshold, once]);

  return { ref, inView };
}
