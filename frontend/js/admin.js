requireLogin();

const message = document.getElementById("message");
const userList = document.getElementById("userList");
const currentAdmin = JSON.parse(sessionStorage.getItem("taskflowUser") || "{}");
const adminName = currentAdmin.name || "Administrator";
const adminInitials = getInitials(adminName);

document.getElementById("sidebarAdminName").textContent = adminName;
document.getElementById("sidebarAdminInitials").textContent = adminInitials;
document.getElementById("topAdminName").textContent = adminName;
document.getElementById("topAdminInitials").textContent = adminInitials;
document.getElementById("adminLogout").addEventListener("click", logout);
userList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-user]");
  if (button) deleteUser(button.dataset.deleteUser);
});

async function loadAdmin() {
  try {
    const me = await apiRequest("/auth/me");
    if (me.data.user.role !== "Admin") {
      window.location.href = "dashboard.html";
      return;
    }
    await Promise.all([loadStatistics(), loadUsers(), loadTasks()]);
  } catch (error) {
    message.textContent = error.message;
    message.className = "message error";
  }
}

async function loadStatistics() {
  const result = await apiRequest("/admin/dashboard");
  const stats = result.data.statistics;
  document.getElementById("statistics").innerHTML = `
    ${[
      ["Total users", stats.totalUsers, "♙", "Registered accounts"],
      ["Total tasks", stats.totalTasks, "✓", "Across all users"],
      ["Pending", stats.pendingTasks, "◷", "Waiting to get started"],
      ["In progress", stats.inProgressTasks, "↗", "Currently being worked on"],
      ["Completed", stats.completedTasks, "✓", "Successfully finished"],
    ].map(([label, value, icon, caption]) => `
      <article class="admin-stat-card">
        <div class="admin-stat-heading">
          <span class="admin-stat-label">${label}</span>
          <span class="admin-stat-icon" aria-hidden="true">${icon}</span>
        </div>
        <p class="admin-stat-value">${value}</p>
        <p class="admin-stat-caption">${caption}</p>
      </article>
    `).join("")}`;
}

async function loadUsers() {
  const search = document.getElementById("userSearch").value;
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  const result = await apiRequest(`/admin/users${query}`);
  userList.innerHTML = result.data.users.length
    ? result.data.users.map((user) => `
      <article class="admin-list-item">
        <span class="admin-list-avatar" aria-hidden="true">${escapeHtml(getInitials(user.name))}</span>
        <span class="admin-list-copy">
          <strong>${escapeHtml(user.name)}</strong>
          <small>${escapeHtml(user.email)}</small>
        </span>
        <span class="admin-role${user.role === "Admin" ? " is-admin" : ""}">${escapeHtml(user.role)}</span>
        ${user.role !== "Admin" ? `<button class="admin-delete" type="button" data-delete-user="${escapeHtml(user._id)}">Delete</button>` : ""}
      </article>
    `).join("")
    : '<p class="admin-empty">No users found.</p>';
}

async function loadTasks() {
  const result = await apiRequest("/admin/tasks");
  document.getElementById("taskList").innerHTML = result.data.tasks.length
    ? result.data.tasks.map((task) => `
      <article class="admin-list-item">
        <span class="admin-task-mark" aria-hidden="true">✓</span>
        <span class="admin-list-copy">
          <strong>${escapeHtml(task.title)}</strong>
          <small>${escapeHtml(task.subject)} · ${escapeHtml(task.user ? task.user.name : "Unknown")}</small>
          <span class="admin-task-meta">
            <span class="admin-task-status ${getStatusClass(task.status)}">${escapeHtml(task.status)}</span>
            <span class="admin-task-priority ${task.priority === "High" ? "is-high" : ""}">${escapeHtml(task.priority)} priority</span>
          </span>
        </span>
      </article>
    `).join("")
    : '<p class="admin-empty">No tasks yet.</p>';
}

async function deleteUser(id) {
  if (!window.confirm("Delete this user and all of their tasks?")) return;
  try {
    await apiRequest(`/admin/users/${id}`, { method: "DELETE" });
    await loadUsers();
  } catch (error) {
    message.textContent = error.message;
    message.className = "message error";
  }
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value ?? "";
  return element.innerHTML;
}

function getInitials(name) {
  return String(name || "User")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function getStatusClass(status) {
  if (status === "Completed") return "is-completed";
  if (status === "In Progress") return "is-progress";
  return "is-pending";
}

document.getElementById("userSearch").addEventListener("input", loadUsers);
loadAdmin();
