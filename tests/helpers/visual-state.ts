import type { Page } from '@playwright/test';

/** Audit the rendered, settled state without disabling motion or changing colors. */
export async function settleVisualState(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const animations = document
      .getAnimations()
      .filter(
        (animation) =>
          animation.playState === 'running' &&
          animation.effect &&
          Number.isFinite(Number(animation.effect.getComputedTiming().endTime)),
      );
    await Promise.allSettled(animations.map((animation) => animation.finished));
  });
}
