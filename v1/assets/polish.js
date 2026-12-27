const picker = document.querySelector('[data-range-picker]');
if (picker) {
  const buttons = [...picker.querySelectorAll('[data-range-to]')];
  const images = [...picker.querySelectorAll('[data-peek-for]')];
  function choose(button) {
    if (button.getAttribute('aria-pressed') === 'true') return;
    buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    images.forEach(image => { image.hidden = image.dataset.peekFor !== button.dataset.rangeTo; });
  }
  buttons.forEach(button => {
    button.addEventListener('click', () => choose(button));
    button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') choose(button); });
    button.addEventListener('focus', () => choose(button));
  });
  // arrow-key travel between options (focus moves with selection; no animation on the key itself)
  picker.addEventListener('keydown', event => {
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = buttons[(i + 1) % buttons.length];
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = buttons[(i - 1 + buttons.length) % buttons.length];
    if (event.key === 'Home') next = buttons[0];
    if (event.key === 'End') next = buttons[buttons.length - 1];
    if (next) { event.preventDefault(); next.focus(); }
  });
  // nav menu links preselect the matching range item before the anchor scrolls
  document.querySelectorAll('.menu-col a[data-range-to], .nav__item a[data-range-to]').forEach(link => {
    link.addEventListener('click', () => {
      const target = buttons.find(b => b.dataset.rangeTo === link.dataset.rangeTo);
      if (target) choose(target);
    });
  });
}
