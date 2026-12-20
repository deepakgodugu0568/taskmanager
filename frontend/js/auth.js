function requireLogin() {
  if (!sessionStorage.getItem("taskflowToken")) {
    window.location.href = "login.html";
  }
}

async function logout() {
  try {
    if (
      "serviceWorker" in navigator
      && "PushManager" in window
      && sessionStorage.getItem("taskflowToken")
    ) {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = registration
        ? await registration.pushManager.getSubscription()
        : null;
      if (subscription) {
        await apiRequest("/users/push-subscriptions", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
    }
  } catch (error) {
    console.error("Could not remove this device's push subscription during logout:", error);
  } finally {
    sessionStorage.removeItem("taskflowToken");
    sessionStorage.removeItem("taskflowUser");
    window.location.href = "login.html";
  }
}

const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("message");
    message.textContent = "";
    message.className = "message";

    try {
      const result = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("email").value,
          password: document.getElementById("password").value,
        }),
      });
      sessionStorage.setItem("taskflowToken", result.data.token);
      sessionStorage.setItem("taskflowUser", JSON.stringify(result.data.user));
      window.location.href = result.data.user.role === "Admin" ? "admin.html" : "dashboard.html";
    } catch (error) {
      message.textContent = error.message || "Login failed.";
      message.classList.add("error");
    }
  });
}

const forgotPasswordForm = document.getElementById("forgotPasswordForm");
if (forgotPasswordForm) {
  forgotPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("message");
    const submitButton = forgotPasswordForm.querySelector("button[type='submit']");
    message.textContent = "";
    message.className = "message auth-message";
    submitButton.disabled = true;

    try {
      const result = await apiRequest("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: document.getElementById("email").value }),
      });
      message.textContent = result.message;
      message.classList.add("success");
    } catch (error) {
      message.textContent = error.message || "Unable to request a password reset.";
      message.classList.add("error");
    } finally {
      submitButton.disabled = false;
    }
  });
}

const resetPasswordForm = document.getElementById("resetPasswordForm");
if (resetPasswordForm) {
  const message = document.getElementById("message");
  const resetToken = new URLSearchParams(window.location.search).get("token");
  const submitButton = resetPasswordForm.querySelector("button[type='submit']");

  if (!resetToken) {
    message.textContent = "This password reset link is invalid or incomplete.";
    message.classList.add("error");
    submitButton.disabled = true;
  }

  resetPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message.textContent = "";
    message.className = "message auth-message";

    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    if (password !== confirmPassword) {
      message.textContent = "Passwords do not match.";
      message.classList.add("error");
      return;
    }

    submitButton.disabled = true;
    try {
      const result = await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, password, confirmPassword }),
      });
      message.textContent = result.message;
      message.classList.add("success");
      resetPasswordForm.reset();
    } catch (error) {
      message.textContent = error.message || "Unable to reset your password.";
      message.classList.add("error");
    } finally {
      submitButton.disabled = false;
    }
  });
}

const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("message");
    message.textContent = "";
    message.className = "message";

    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    if (password !== confirmPassword) {
      message.textContent = "Passwords do not match.";
      message.classList.add("error");
      return;
    }

    try {
      const result = await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("name").value,
          email: document.getElementById("email").value,
          password,
          confirmPassword,
        }),
      });
      sessionStorage.setItem("taskflowToken", result.data.token);
      sessionStorage.setItem("taskflowUser", JSON.stringify(result.data.user));
      window.location.href = "dashboard.html";
    } catch (error) {
      message.textContent = error.message || "Registration failed.";
      message.classList.add("error");
    }
  });
}
