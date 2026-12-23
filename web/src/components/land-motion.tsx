"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

/**
 * 소개 · 요금제 화면이 함께 쓰는 움직임 — 규칙은 globals.css의 land-*.
 * 동작 줄이기를 켜면 CSS가 처음부터 다 보여 준다.
 */

/** 움직임이 시작되는 때를 늦추는 값 — CSS가 var(--land-delay)로 읽는다. */
export function delay(ms: number): CSSProperties {
  return { "--land-delay": `${ms}ms` } as CSSProperties;
}

/** .land-pop이 나타나는 차례 — Reveal이 화면에 들어온 뒤로부터. */
export function pop(ms: number): CSSProperties {
  return { "--land-pop-delay": `${ms}ms` } as CSSProperties;
}

/** 화면에 들어오면 한 번 true가 된다 — 내리면서 나타나는 움직임의 시작 신호. */
export function useInView<T extends Element>(threshold = 0.25) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, inView] as const;
}

/** 내리다 화면에 들어오면 아래에서 살짝 떠오른다. 안의 .land-pop은 이때 차례로 나타난다. */
export function Reveal({
  children,
  className,
  wait = 0,
}: {
  children: ReactNode;
  className?: string;
  wait?: number;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={cn("land-reveal", inView && "is-visible", className)}
      style={delay(wait)}
    >
      {children}
    </div>
  );
}
