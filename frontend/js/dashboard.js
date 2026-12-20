requireLogin();

const dashboardMessage = document.getElementById("dashboardMessage");

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value ?? "";
  return element.innerHTML;
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function renderRecentTask(task) {
  const dueDate = task.dueDate
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(task.dueDate))
    : "No due date";

  return `
    <article class="recent-task">
      <div class="recent-task-main">
        <h3>${escapeHtml(task.title)}</h3>
        <p>${escapeHtml(task.subject)} <span aria-hidden="true">·</span> Due ${escapeHtml(dueDate)}</p>
      </div>
      <span class="task-badge status-${statusClass(task.status)}">${escapeHtml(task.status)}</span>
      <a class="recent-task-link" href="tasks.html" aria-label="Open tasks">→</a>
    </article>`;
}

async function loadDashboard() {
  try {
    const [
      meResult,
      recentResult,
      totalResult,
      pendingResult,
      inProgressResult,
      completedResult,
    ] = await Promise.all([
      apiRequest("/auth/me"),
      apiRequest("/tasks?limit=5&sort=createdAt&order=desc"),
      apiRequest("/tasks?limit=1"),
      apiRequest("/tasks?status=Pending&limit=1"),
      apiRequest("/tasks?status=In%20Progress&limit=1"),
      apiRequest("/tasks?status=Completed&limit=1"),
    ]);

    const completed = completedResult.data.pagination.total;
    const total = totalResult.data.pagination.total;
    const percentage = total ? Math.round((completed / total) * 100) : 0;

    document.getElementById("welcome").textContent = `Welcome back, ${meResult.data.user.name}`;
    document.getElementById("totalTasks").textContent = total;
    document.getElementById("pendingTasks").textContent = pendingResult.data.pagination.total;
    document.getElementById("inProgressTasks").textContent = inProgressResult.data.pagination.total;
    document.getElementById("completedTasks").textContent = completed;
    document.getElementById("completionRate").textContent = percentage;
    document.getElementById("progressSummary").textContent = total
      ? `${completed} of ${total} tasks completed. Keep up the momentum!`
      : "Create your first task and start building momentum.";
    document.getElementById("progressBar").style.width = `${percentage}%`;
    document.getElementById("progressTrack").setAttribute("aria-valuenow", String(percentage));

    const recentTasks = recentResult.data.tasks;
    document.getElementById("recentTasks").innerHTML = recentTasks.length
      ? recentTasks.map(renderRecentTask).join("")
      : `<div class="empty-state"><strong>No tasks yet</strong><p>Add your first assignment to see it here.</p><a class="primary-button" href="tasks.html">Go to my tasks</a></div>`;
  } catch (error) {
    if (error.message && /token|authentication/i.test(error.message)) {
      logout();
      return;
    }

    dashboardMessage.textContent = error.message || "Could not load your dashboard.";
    dashboardMessage.className = "message error";
    document.getElementById("recentTasks").innerHTML =
      `<div class="empty-state"><strong>Dashboard unavailable</strong><p>${escapeHtml(dashboardMessage.textContent)}</p></div>`;
  }
}

document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
}).format(new Date());
document.getElementById("logoutButton").addEventListener("click", logout);

loadDashboard();
