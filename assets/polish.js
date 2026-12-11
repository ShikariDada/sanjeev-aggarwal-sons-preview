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
}
