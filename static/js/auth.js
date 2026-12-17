document.addEventListener('DOMContentLoaded', () => {
  const authModal = document.getElementById('auth-modal');
  const openAuthBtn = document.getElementById('open-auth-modal-btn');
  const loginWrapper = document.getElementById('login-form-wrapper');
  const registerWrapper = document.getElementById('register-form-wrapper');

  const loginForm = loginWrapper ? loginWrapper.querySelector('form') : null;
  const registerForm = registerWrapper ? registerWrapper.querySelector('form') : null;
  const autofillBtn = document.getElementById('autofill-test-user-btn');

  if (autofillBtn) {
    autofillBtn.addEventListener('click', () => {
      const usernameInput = document.getElementById('login-username');
      const passwordInput = document.getElementById('login-password');
      if (usernameInput) usernameInput.value = 'test_user';
      if (passwordInput) passwordInput.value = 'TestPass123!';
      const submitBtn = loginForm ? loginForm.querySelector('button[type="submit"]') : null;
      if (submitBtn) submitBtn.focus();
    });
  }

  function setNav(itemsHtml){
    const navList = document.querySelectorAll('.nav-list')[1];
    if(!navList) return;
    navList.querySelectorAll(':scope > li:not(.theme-item)').forEach(li => li.remove());
    navList.insertAdjacentHTML('afterbegin', itemsHtml);
  }

  if (openAuthBtn && authModal) {
    openAuthBtn.addEventListener('click', ()=>{
      if(loginWrapper) loginWrapper.style.display = 'block';
      if(registerWrapper) registerWrapper.style.display = 'none';
      authModal.showModal();
    });
  }

  if(authModal){
    authModal.addEventListener('close', () =>{
      if(document.body.dataset.loggedIn !== 'true'){
        window.pendingAction = null;
      }
    })
  }

  const closeAuthButtons = authModal ? authModal.querySelectorAll('.modal-close-button') : [];
  closeAuthButtons.forEach(btn=>{
    btn.addEventListener('click', ()=> authModal.close());
  })

  const switchLinks = authModal ? authModal.querySelectorAll('.auth-switch-button a'): [];
  switchLinks.forEach(link => {
    link.addEventListener('click', (e) =>{
      e.preventDefault();

      if(link.textContent.toLowerCase().includes('sign up')){
        if(loginWrapper) loginWrapper.style.display = 'none';
        if(registerWrapper) registerWrapper.style.display = 'block';
      } else{
        if(loginWrapper) loginWrapper.style.display = 'block';
        if(registerWrapper) registerWrapper.style.display = 'none';
      }
    });
  });

  if(loginForm){
    loginForm.addEventListener('submit', async(e)=>{
      e.preventDefault();
      const submitButton = loginForm.querySelector('button[type="submit"]')
      if(submitButton.disabled) return;
      submitButton.disabled = true;

      const formData = new FormData(loginForm);
      const data = Object.fromEntries(formData.entries());

      try{
        const response = await fetch('/login', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(data)
        });
        const result = await response.json();
        if(response.ok && result.success){
          const resume = window.pendingAction;
          window.pendingAction = null;
          window.showPopup(`Welcome back, ${(result.username)}!`, 'success');
          authModal.close();
          loginForm.reset();
          document.body.dataset.loggedIn = 'true';
          setNav(`<li><a id="username" href="/profile">${escapeHtml(result.username)}</a></li><li><button type="button" id="logout-btn">Logout</button></li>`);
          if(resume){
            resume();
          }
        } else{
          window.showPopup(result.error || 'Login failed!', 'error');
        }
      } catch(err){
        window.showPopup('Network error during login!', 'error');
      } finally {
        submitButton.disabled = false;
      }
    });
  }

  if(registerForm){
      registerForm.addEventListener('submit', async(e)=>{
        e.preventDefault();

        const submitButton = registerForm.querySelector('button[type="submit"]')
        if(submitButton.disabled) return;
        submitButton.disabled = true;

        const formData = new FormData(registerForm);
        const data = Object.fromEntries(formData.entries());

        try{
          const response = await fetch('/register', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
          });
          const result = await response.json();
          if(response.ok && result.success){
            const resume = window.pendingAction;
            window.pendingAction = null;
            window.showPopup('Account created!', 'success');
            authModal.close();
            registerForm.reset();
            document.body.dataset.loggedIn = 'true';
            setNav(`<li><a id="username" href="/profile">${escapeHtml(result.username)}</a></li><li><button type="button" id="logout-btn">Logout</button></li>`);
            if(resume){
            resume();
            }
          } else{
            window.showPopup(result.error || 'Registration failed!', 'error');
          }
        } catch(err){
          window.showPopup('Network error during registration!', 'error');
        } finally {
          submitButton.disabled = false;
        }
      });
  }

  document.addEventListener('click', async(e)=>{
    if(e.target.closest('#logout-btn')){
      e.preventDefault();
      try{
        const res = await fetch('/logout', {method: 'POST', headers: {'Content-Type' : 'application/json'} });
        if(res.ok){
          document.body.dataset.loggedIn = 'false';
          window.showPopup('You have been logged out!', 'success');
          setNav(`<li><button type="button" id="open-auth-modal-btn">Login/Register</button></li>`);
          document.getElementById('open-auth-modal-btn').addEventListener('click', ()=>{
            if (loginWrapper) loginWrapper.style.display = 'block';
            if  (registerWrapper) registerWrapper.style.display = 'none';
            authModal.showModal();
          });
        }
      } catch(err){
        window.showPopup('Logout Failed!', 'error');
      }
    }
  });


});