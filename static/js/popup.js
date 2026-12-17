"use strict"
document.addEventListener('DOMContentLoaded', () => {
  function initToast(toast) {
    const removeToast = () => {
      toast.style.opacity = '0';
      setTimeout(()=> toast.remove(), 300);
    };

  const closeBtn = toast.querySelector('.popup-close-button');
  if(closeBtn) closeBtn.addEventListener('click', removeToast);

  setTimeout(removeToast, 3000);
  }

  document.querySelectorAll('.popup-toast').forEach(initToast);

  window.showPopup = (message, type = 'success') => {
    const container = document.getElementById('popup-container');
    if(!container) return;

    const toast = document.createElement('div');
    toast.className = `popup-toast type-${type}`;
    toast.innerHTML = `
      <span class="popup-message"></span>
      <button type="button" class="popup-close-button" aria-label="Close"></button>
    `;
    toast.querySelector('.popup-message').textContent = message;
    container.appendChild(toast);
    initToast(toast);
  }
})
