requireLogin();

const message = document.getElementById("message");

function showMessage(text, kind) {
  message.textContent = text;
  message.className = `message ${kind}`;
}

function errorText(error) {
  if (Array.isArray(error.errors) && error.errors.length) {
    return error.errors.map((item) => item.message).join(" ");
  }
  return error.message || "The request could not be completed.";
}

async function loadProfile() {
  try {
    const result = await apiRequest("/users/profile");
    const user = result.data.user;
    document.getElementById("name").value = user.name;
    document.getElementById("email").value = user.email;
    document.getElementById("profileDisplayName").textContent = user.name;
    document.getElementById("profileDisplayEmail").textContent = user.email;
    document.getElementById("profileAvatar").textContent = user.name.trim().charAt(0).toUpperCase();
    document.getElementById("profileRole").textContent = user.role;
  } catch (error) {
    if (error.message && /token|authentication/i.test(error.message)) {
      logout();
      return;
    }
    showMessage(errorText(error), "error");
  }
}

document.getElementById("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = document.getElementById("profileSubmit");
  submitButton.disabled = true;

  try {
    const result = await apiRequest("/users/profile", {
      method: "PUT",
      body: JSON.stringify({ name: document.getElementById("name").value.trim() }),
    });
    const user = result.data.user;
    document.getElementById("profileDisplayName").textContent = user.name;
    document.getElementById("profileAvatar").textContent = user.name.trim().charAt(0).toUpperCase();
    showMessage(result.message || "Profile updated successfully.", "success");
  } catch (error) {
    showMessage(errorText(error), "error");
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("passwordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const newPassword = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  if (newPassword !== confirmPassword) {
    showMessage("Password confirmation does not match.", "error");
    return;
  }

  const submitButton = document.getElementById("passwordSubmit");
  submitButton.disabled = true;
  try {
    const result = await apiRequest("/auth/change-password", {
      method: "PUT",
      body: JSON.stringify({
        currentPassword: document.getElementById("currentPassword").value,
        newPassword,
        confirmPassword,
      }),
    });
    showMessage(result.message || "Password changed successfully.", "success");
    event.target.reset();
  } catch (error) {
    showMessage(errorText(error), "error");
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
}).format(new Date());
document.getElementById("logoutButton").addEventListener("click", logout);

loadProfile();
