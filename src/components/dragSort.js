// ==========================================================================
// COMPONENT: VERSLEPEN
// Verandert de volgorde van blokken met een sleepgreep (vinger of muis),
// of met de pijltjestoetsen als de greep geselecteerd is
// ==========================================================================

const EDGE = 70;         // zo dicht bij de rand (px) scrolt de lijst mee
const SCROLL_SPEED = 8;  // px per beeld

function findScroller(element) {
  for (let el = element.parentElement; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/**
 * @param {HTMLElement} item - Blok dat versleept wordt; de andere blokken staan ernaast
 * @param {HTMLElement} handle - Sleepgreep in het blok
 * @param {Function} onChange - Na een nieuwe volgorde
 */
export function makeSortable(item, handle, onChange) {
  handle.addEventListener('keydown', (e) => {
    const other = e.key === 'ArrowUp' ? item.previousElementSibling
      : e.key === 'ArrowDown' ? item.nextElementSibling : null;
    if (!other) return;
    e.preventDefault();
    // Het andere blok verhuist, zodat de greep geselecteerd blijft
    item.parentElement.insertBefore(other, e.key === 'ArrowUp' ? item.nextElementSibling : item);
    onChange();
  });

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const container = item.parentElement;

    // Ingeklapt passen er meer oefeningen op het scherm
    container.classList.add('sorting');
    item.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);

    const startY = e.clientY;
    const startTop = item.getBoundingClientRect().top;
    const scroller = findScroller(item);
    let pointerY = startY;
    let frame = null;

    const middle = (el) => {
      const { top, height } = el.getBoundingClientRect();
      return top + height / 2;
    };

    const place = () => {
      const top = startTop + pointerY - startY;
      const center = top + item.offsetHeight / 2;

      // De buren verhuizen, niet het blok zelf: dat zou het slepen afbreken
      while (item.nextElementSibling && middle(item.nextElementSibling) < center) {
        container.insertBefore(item.nextElementSibling, item);
      }
      while (item.previousElementSibling && middle(item.previousElementSibling) > center) {
        container.insertBefore(item.previousElementSibling, item.nextElementSibling);
      }

      item.style.transform = '';
      item.style.transform = `translateY(${top - item.getBoundingClientRect().top}px)`;
    };

    const autoScroll = () => {
      if (scroller) {
        const { top, bottom } = scroller.getBoundingClientRect();
        const before = scroller.scrollTop;
        if (pointerY < top + EDGE) scroller.scrollTop -= SCROLL_SPEED;
        else if (pointerY > bottom - EDGE) scroller.scrollTop += SCROLL_SPEED;
        if (scroller.scrollTop !== before) place();
      }
      frame = requestAnimationFrame(autoScroll);
    };

    const move = (ev) => {
      pointerY = ev.clientY;
      // Pas meescrollen als er echt gesleept wordt
      frame ??= requestAnimationFrame(autoScroll);
      place();
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('lostpointercapture', stop);
      container.classList.remove('sorting');
      item.classList.remove('dragging');
      item.style.transform = '';
      item.scrollIntoView({ block: 'nearest' });
      onChange();
    };

    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', stop);
  });
}
