export const throwRing = `<svg class="throw-progress" viewBox="0 0 70 70" aria-hidden="true"><circle cx="35" cy="35" r="32" pathLength="100" fill="none"/></svg>`;

export function drawThrowCharge(button, active, progress) {
  button.classList.toggle('charging', active);
  if (active) button.style.setProperty('--throw-fill', 100 - 100 * progress);
}

export function makeDesktopThrow() {
  const button = document.createElement('button');
  button.className = 'desktop-throw';
  button.type = 'button';
  button.title = 'Throw (G)';
  button.setAttribute('aria-label', 'Throw held object');
  button.innerHTML = '<span aria-hidden="true">G</span>' + throwRing;
  button.hidden = true;
  document.body.append(button);
  return button;
}
