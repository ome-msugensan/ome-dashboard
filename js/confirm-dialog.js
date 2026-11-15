(function () {
  'use strict';
  // Return a promise rather than replacing window.confirm's synchronous contract.
  window.omeConfirm = function ({ title, message, action, destructive = false }) {
    return new Promise(resolve => {
      const previousFocus = document.activeElement;
      const dialog = document.createElement('dialog');
      dialog.className = 'ome-confirm';
      dialog.setAttribute('aria-labelledby', 'ome-confirm-title');
      dialog.setAttribute('aria-describedby', 'ome-confirm-message');
      dialog.innerHTML = '<div class="ome-confirm-head"><h2 id="ome-confirm-title"></h2><button class="ome-confirm-close" type="button" aria-label="Close confirmation">×</button></div><p id="ome-confirm-message"></p><div class="ome-confirm-actions"><button type="button" class="ome-confirm-cancel">Cancel</button><button type="button" class="ome-confirm-action"></button></div>';
      dialog.querySelector('h2').textContent = title;
      dialog.querySelector('p').textContent = message;
      const accept = dialog.querySelector('.ome-confirm-action');
      accept.textContent = action;
      if (destructive) accept.classList.add('is-destructive');
      document.body.append(dialog);
      let accepted = false;
      const dismiss = () => dialog.close();
      dialog.querySelector('.ome-confirm-close').onclick = dismiss;
      dialog.querySelector('.ome-confirm-cancel').onclick = dismiss;
      accept.onclick = () => { accepted = true; dismiss(); };
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
        resolve(accepted);
      }, { once: true });
      dialog.showModal();
      dialog.querySelector('.ome-confirm-cancel').focus();
    });
  };
})();
