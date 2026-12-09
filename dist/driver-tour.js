import { driver } from './driver-1.14.0.js';

export function loadDriverStyles() {
  return new Promise((resolve, reject) => {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = new URL('./driver-1.14.0.css', import.meta.url).href;
    sheet.onload = resolve;
    sheet.onerror = () => {
      sheet.remove();
      reject(new Error('The walkthrough stylesheet is unavailable.'));
    };
    document.head.append(sheet);
  });
}

export function createDriverTour({ steps, target, prepare, onFinish, reducedMotion }) {
  let completed = false;
  return driver({
    animate: !reducedMotion,
    showProgress: true,
    overlayColor: '#102447',
    overlayOpacity: 0.62,
    overlayClickBehavior: 'none',
    popoverClass: 'decision-tour-popover',
    stagePadding: 4,
    stageRadius: 12,
    doneBtnText: 'Finish',
    steps: steps.map(({ title, description }) => ({
      element: target,
      popover: { title, description, side: 'top' }
    })),
    onNextClick: (_element, _step, { driver: tour }) => {
      const index = tour.getActiveIndex();
      if (index + 1 === steps.length) {
        completed = true;
        tour.destroy();
        return;
      }
      prepare(index + 1);
      tour.moveNext();
    },
    onPrevClick: (_element, _step, { driver: tour }) => {
      const index = tour.getActiveIndex();
      if (index === 0) return;
      prepare(index - 1);
      tour.movePrevious();
    },
    onDestroyed: () => onFinish(completed)
  });
}
