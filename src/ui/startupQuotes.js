import { STARTUP_QUOTES } from '../data/startupQuotes.js';

const screen = document.getElementById('enter');
const quote = document.getElementById('startup-quote');

if (screen?.classList.contains('loading') && quote && STARTUP_QUOTES.length) {
  let remaining = [], previous;
  const showNext = () => {
    if (!remaining.length) {
      remaining = [...STARTUP_QUOTES];
      for (let i = remaining.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
      }
      const last = remaining.length - 1;
      if (last > 0 && remaining[last] === previous) {
        [remaining[0], remaining[last]] = [remaining[last], remaining[0]];
      }
    }
    previous = remaining.pop();
    quote.textContent = previous;
    quote.hidden = false;
  };

  const stop = () => {
    clearInterval(timer);
    observer.disconnect();
    quote.hidden = true;
    quote.textContent = '';
  };
  const observer = new MutationObserver(() => {
    if (!screen.classList.contains('loading')) stop();
  });
  showNext();
  const timer = setInterval(() => {
    if (screen.classList.contains('loading')) showNext();
    else stop();
  }, 7300);
  observer.observe(screen, { attributes: true, attributeFilter: ['class'] });
}
