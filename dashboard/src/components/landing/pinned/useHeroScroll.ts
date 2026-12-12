import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getLenis } from '../kit';
import { CARDS, ENTRY, FLOAT, GHOST, HEADLINE_PUSH, MOBILE_DISTANCE, SCRUB, T } from './heroConfig';

gsap.registerPlugin(ScrollTrigger);

type CardId = keyof typeof CARDS;
const IDS: CardId[] = ['left', 'center', 'right'];

/**
 * Entry animation (plays once), idle float, desktop mouse parallax, and the scrubbed scroll timeline.
 * Scroll progress p runs 0 to 1 over the short pinned runway; after that the hero simply scrolls away.
 * Every card layer owns a single kind of motion (see PinnedHero.tsx) so tweens never fight.
 */
export function useHeroScroll(rootRef: RefObject<HTMLElement>, reduced: boolean) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;

    const q = <E extends Element = HTMLElement>(sel: string) => gsap.utils.toArray<E>(sel, root);
    const one = (sel: string) => root.querySelector<HTMLElement>(sel)!;
    const card = (id: CardId, layer = '') => one(`[data-card="${id}"]${layer ? ` ${layer}` : ''}`);

    // Lenis is created by the page after this effect, so attach on the next frames.
    let raf = 0;
    let tries = 0;
    let detachLenis: (() => void) | null = null;
    const attachLenis = () => {
      const lenis = getLenis();
      if (lenis) {
        lenis.on('scroll', ScrollTrigger.update);
        detachLenis = () => lenis.off('scroll', ScrollTrigger.update);
      } else if (++tries < 60) {
        raf = requestAnimationFrame(attachLenis);
      }
    };
    attachLenis();

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add(
        { wide: '(min-width: 1024px)', small: '(max-width: 1023px)', fine: '(hover: hover) and (pointer: fine)' },
        (mc) => {
          const small = !!mc.conditions?.small;
          const fine = !!mc.conditions?.fine;
          const k = small ? MOBILE_DISTANCE : 1;

          const words = q('.ph-w');
          const ghosts = q('.ph-ghost');
          const ghostA = one('.ph-ghost--a');
          const ghostB = one('.ph-ghost--b');
          const head = one('.ph-head');

          /* ---------------- ENTRY: bg, headline, pink echo, centre, left, right, copy ---------------- */
          const floats: gsap.core.Tween[] = [];
          let visible = true;
          // Idle float and mouse parallax only run while the hero is on screen.
          const io = new IntersectionObserver(([e]) => {
            visible = e.isIntersecting;
            floats.forEach((t) => (visible ? t.resume() : t.pause()));
          });
          io.observe(root);
          // Held until the display font is ready (or 900ms at most) so the headline is measured and revealed once.
          const entry = gsap.timeline({ defaults: { ease: ENTRY.ease }, paused: true });
          const fonts = document.fonts;
          const start = () => entry.play();
          if (!fonts || fonts.status === 'loaded') start();
          else Promise.race([fonts.ready, new Promise((r) => window.setTimeout(r, 900))]).then(start);
          entry
            .from('.ph-bg', { opacity: 0, duration: 1.4, ease: 'power2.out' }, ENTRY.bg)
            .from('.ph-glow', { scale: 0.85, duration: 1.8, stagger: 0.15, ease: 'power2.out' }, ENTRY.bg)
            .from(words, { yPercent: 118, duration: ENTRY.wordDuration, stagger: ENTRY.wordStagger }, ENTRY.words)
            .from('.ph-announce', { y: -12, opacity: 0, duration: 0.8, ease: 'power3.out' }, ENTRY.words + 0.2)
            .from(ghosts, { opacity: 0, xPercent: (i) => (i === 0 ? -4 : 4), duration: 1.1, stagger: 0.18, ease: 'power3.out' }, ENTRY.ghost);

          // Centre first, then left, then right, each settling with a smooth scale + position.
          (['center', 'left', 'right'] as CardId[]).forEach((id) => {
            const c = CARDS[id];
            const el = card(id);
            gsap.set(el, { transformPerspective: 1000 });
            entry.from(
              el,
              { x: `${c.from.x * (small ? 0.5 : 1)}vw`, y: `${c.from.y}vh`, rotationY: c.from.rotateY, scale: id === 'center' ? 0.82 : 0.9, opacity: 0, duration: ENTRY.cardDuration, ease: 'expo.out' },
              ENTRY.cards + c.delay,
            );
          });

          entry
            .from('.ph-copy', { y: 16, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out' }, ENTRY.copy)
            .from('.ph-ctas', { y: 18, opacity: 0, duration: 0.9, ease: 'power3.out' }, ENTRY.copy)
            .from('.ph-badge', { opacity: 0, y: 8, duration: 0.7, stagger: 0.15, ease: 'power2.out' }, ENTRY.copy + 0.15);
          entry.eventCallback('onComplete', () => {
            // Idle float starts once the cards have landed; it lives on its own layer.
            IDS.forEach((id) => {
              floats.push(gsap.to(card(id, '.ph-card-float'), { y: FLOAT[id][0] * (id === 'center' ? 1 : -1), duration: FLOAT[id][1], ease: 'sine.inOut', yoyo: true, repeat: -1 }));
            });
            if (!visible) floats.forEach((t) => t.pause());
          });

          /* ---------------- MOUSE PARALLAX (desktop pointer only) ---------------- */
          let onMove: ((e: PointerEvent) => void) | null = null;
          const stage = one('.ph-stage');
          if (fine && !small) {
            const to = IDS.map((id) => {
              const rot = card(id, '.ph-card-rot');
              gsap.set(rot, { transformPerspective: 900 });
              return {
                id,
                x: gsap.quickTo(rot, 'x', { duration: 0.9, ease: 'power3.out' }),
                y: gsap.quickTo(rot, 'y', { duration: 0.9, ease: 'power3.out' }),
                r: gsap.quickTo(rot, 'rotationY', { duration: 0.9, ease: 'power3.out' }),
              };
            });
            onMove = (e) => {
              const nx = (e.clientX / window.innerWidth) * 2 - 1;
              const ny = (e.clientY / window.innerHeight) * 2 - 1;
              to.forEach((t) => {
                const d = CARDS[t.id].depth;
                t.x(-nx * d);
                t.y(-ny * d * 0.6);
                t.r(nx * 7);
              });
            };
            stage.addEventListener('pointermove', onMove, { passive: true });
          }

          /* ---------------- SCROLL TIMELINE ---------------- */
          const tl = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: SCRUB, invalidateOnRefresh: true },
          });
          tl.set({}, {}, 1); // length 1, so positions equal scroll progress

          const [c0, c1] = T.cards;
          IDS.forEach((id) => {
            const c = CARDS[id];
            const fly = card(id, '.ph-card-fly');
            gsap.set(fly, { transformPerspective: 1000, willChange: 'transform' });
            tl.to(
              fly,
              { x: `${c.x * c.speed * k}vw`, y: `${c.y * c.speed * k}vh`, rotation: c.rotateZ, rotationY: c.rotateY, scale: 1 + (c.scale - 1) * (small ? 0.7 : 1), duration: c1 - c0 },
              c0,
            );
          });
          // Sides recede while the centre card becomes the focus, then everything releases naturally.
          tl.to(['[data-card="left"] .ph-card-fly', '[data-card="right"] .ph-card-fly'], { opacity: 0.55, duration: T.release[1] - T.release[0] }, T.release[0]);

          const [h0, h1] = T.headline;
          gsap.set(head, { transformOrigin: '50% 40%', willChange: 'transform' });
          tl.to(head, { scale: HEADLINE_PUSH.scale, y: `${HEADLINE_PUSH.yVh}vh`, duration: h1 - h0 }, h0);
          tl.fromTo(ghostA, { x: `${GHOST.a[0]}vw` }, { x: `${GHOST.a[1]}vw`, duration: h1 - h0 }, h0);
          tl.fromTo(ghostB, { x: `${GHOST.b[0]}vw` }, { x: `${GHOST.b[1]}vw`, duration: h1 - h0 }, h0);
          tl.to(ghosts, { opacity: 0, duration: 0.18 }, 0.8);

          // Lighting drifts independently of the type.
          tl.to('.ph-glow--a', { yPercent: -28, xPercent: 8, duration: 1 }, 0);
          tl.to('.ph-glow--b', { yPercent: 24, xPercent: -10, duration: 1 }, 0);
          tl.to('.ph-glow--c', { scale: 1.3, duration: 1 }, 0);

          return () => {
            io.disconnect();
            if (onMove) stage.removeEventListener('pointermove', onMove);
          };
        },
      );
    }, root);

    let cancelled = false;
    document.fonts?.ready.then(() => !cancelled && ScrollTrigger.refresh());
    const onLoad = () => ScrollTrigger.refresh();
    window.addEventListener('load', onLoad);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      detachLenis?.();
      window.removeEventListener('load', onLoad);
      mm.revert();
      ctx.revert();
    };
  }, [rootRef, reduced]);
}
