document.addEventListener('DOMContentLoaded', () => {
  const lightButton = document.getElementById('theme-light-button');
  const darkButton = document.getElementById('theme-dark-button');

  function setTheme(newTheme){
    const root = document.documentElement;
    root.classList.add('no-transitions');
    root.setAttribute('data-theme', newTheme);
    localStorage.setItem('debate_theme', newTheme);
    root.offsetHeight;
    requestAnimationFrame(()=> root.classList.remove('no-transitions'));

  }
  if(lightButton && darkButton){
    lightButton.addEventListener('click', ()=> setTheme('light'));

    darkButton.addEventListener('click', ()=> setTheme('dark'));
  }
});