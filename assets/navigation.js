(() => {
  const nav = document.getElementById('nav');
  const button = nav.querySelector('.menu-toggle');
  const links = document.getElementById('nav-links');
  const mobile = matchMedia('(max-width: 860px)');
  function close(restoreFocus = false) {
    nav.classList.remove('menu-open');
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus();
  }
  button.hidden = false;
  nav.classList.add('menu-ready');
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    nav.classList.toggle('menu-open', open);
    button.setAttribute('aria-expanded', String(open));
  });
  links.addEventListener('click', event => {
    if (event.target.closest('a')) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('menu-open')) close(true);
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target)) close();
  });
  nav.addEventListener('focusout', event => {
    if (!nav.contains(event.relatedTarget)) close();
  });
  mobile.addEventListener('change', () => close());
})();
