(() => {
  const launch = document.getElementById('lab-enter');
  const status = document.getElementById('lab-load-status');
  if (!launch) return;
  launch.hidden = false;
  let controller;
  launch.addEventListener('click', async () => {
    launch.disabled = true;
    status.textContent = 'Opening lab…';
    try {
      controller ||= await import('./lab/lab.mjs').then(module => module.mountLab(document.getElementById('bringup-lab')));
      controller.open();
      status.textContent = '';
    } catch (error) {
      status.textContent = 'The lab could not load. Please try again; your portfolio links are still available.';
    } finally { launch.disabled = false; }
  });
})();
