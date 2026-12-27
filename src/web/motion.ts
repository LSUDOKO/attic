import { gsap } from "gsap";

/** Every movement on the site. Each one ends in what the page already shows without it, and none runs when a visitor asked for less motion. */

const CALM = "(prefers-reduced-motion: no-preference)";
type Undo = () => void;

function when(query: string, start: () => Undo | void): Undo {
  const media = gsap.matchMedia();
  media.add(query, start);
  return () => media.revert();
}

/** A screen that was cold: the light comes on, a line of light opens, and the picture warms up behind it. */
export function warmUp({ light, dark, beam }: { light: Element; dark: Element; beam: Element }): Undo {
  return when(CALM, () => {
    gsap.timeline()
      .from(light, { opacity: 0, duration: 0.1 }, 0.25)
      .fromTo(beam, { opacity: 1, scaleX: 0 }, { scaleX: 1, duration: 0.25, ease: "power3.out" }, 0.55)
      .fromTo(beam, { scaleY: 1 }, { scaleY: 24, opacity: 0, duration: 0.3, ease: "power2.out", immediateRender: false }, 0.8)
      .fromTo(dark, { opacity: 1 }, { opacity: 0, duration: 1.1, ease: "power1.inOut" }, 0.95);
  });
}

/** Leans `body` a few degrees towards the pointer. `watch` never moves, so the edges can't slip away from under the pointer. */
export function leanToPointer(watch: HTMLElement, body: HTMLElement, isFlat: (over: Element) => boolean): Undo {
  return when(`${CALM} and (hover: hover) and (pointer: fine)`, () => {
    const options = { duration: 0.5, ease: "power3.out" };
    const up = gsap.quickTo(body, "rotationX", options);
    const across = gsap.quickTo(body, "rotationY", options);
    const rest = () => (up(0), across(0));
    const lean = (event: PointerEvent) => {
      if (isFlat(event.target as Element)) return rest();
      const { left, top, width, height } = watch.getBoundingClientRect();
      across(((event.clientX - left) / width - 0.5) * 12);
      up((0.5 - (event.clientY - top) / height) * 8);
    };
    watch.addEventListener("pointermove", lean);
    watch.addEventListener("pointerleave", rest);
    return () => {
      watch.removeEventListener("pointermove", lean);
      watch.removeEventListener("pointerleave", rest);
    };
  });
}

/** A drive's light while it writes. Two blinks in a second, well under the three that may harm somebody. */
export function blink(light: Element): Undo {
  return when(CALM, () => void gsap.fromTo(light, { opacity: 1 }, { opacity: 0, duration: 0.15, repeatDelay: 0.35, repeat: 1, ease: "steps(1)" }));
}

/** Swings a part of the page into place, once, when a visitor gets to it. The words are never faded, so they can always be read. */
export function arrive(part: HTMLElement): Undo {
  return when(CALM, () => {
    if (part.getBoundingClientRect().top < innerHeight) return;
    const swing = gsap.from(part, { y: 48, rotationX: -14, transformPerspective: 900, transformOrigin: "50% 0%", duration: 0.5, ease: "power3.out", paused: true, clearProps: "all" });
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      seen.disconnect();
      swing.play();
    }, { rootMargin: "0px 0px -8% 0px" });
    seen.observe(part);
    return () => seen.disconnect();
  });
}
