requireLogin();

const message = document.getElementById("message");
const taskForm = document.getElementById("taskForm");
const taskEditor = document.getElementById("taskEditor");
const pushReminderButton = document.getElementById("pushReminderButton");
const pushReminderStatus = document.getElementById("pushReminderStatus");
let searchTimer;

document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
}).format(new Date());

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value ?? "";
  return element.innerHTML;
}

function showMessage(text, kind = "success") {
  message.textContent = text;
  message.className = `message ${kind}`;
}

function apiErrorMessage(error) {
  if (Array.isArray(error.errors) && error.errors.length) {
    return error.errors.map((item) => item.message).join(" ");
  }
  return error.message || "The request could not be completed.";
}

function setPushReminderState(enabled, text, isError = false) {
  pushReminderButton.dataset.enabled = String(enabled);
  pushReminderButton.textContent = enabled ? "Disable due reminders" : "Enable due reminders";
  pushReminderButton.disabled = false;
  pushReminderStatus.textContent = text;
  pushReminderStatus.classList.toggle("error", isError);
}

function supportsPushNotifications() {
  return window.isSecureContext
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

function applicationServerKey(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(base64), (character) => character.charCodeAt(0));
}

async function savePushSubscription(subscription) {
  await apiRequest("/users/push-subscriptions", {
    method: "POST",
    body: JSON.stringify(subscription),
  });
}

async function loadPushReminderState() {
  if (!supportsPushNotifications()) {
    pushReminderButton.disabled = true;
    pushReminderStatus.textContent = "This browser does not support push notifications.";
    return;
  }

  if (Notification.permission === "denied") {
    pushReminderButton.disabled = true;
    pushReminderStatus.textContent = "Notifications are blocked in this browser's site settings.";
    return;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = registration
      ? await registration.pushManager.getSubscription()
      : null;
    if (subscription && Notification.permission === "granted") {
      await savePushSubscription(subscription);
      setPushReminderState(true, "Due-date reminders are enabled on this device.");
    }
  } catch (error) {
    setPushReminderState(false, apiErrorMessage(error), true);
  }
}

async function enablePushReminders() {
  if (!supportsPushNotifications()) {
    setPushReminderState(false, "Push notifications require a supported browser and a secure connection.", true);
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    setPushReminderState(false, "Allow notifications in your browser to receive reminders.", true);
    if (permission === "denied") {
      pushReminderButton.disabled = true;
    }
    return;
  }

  const keyResult = await apiRequest("/users/push-public-key");
  await navigator.serviceWorker.register("/service-worker.js");
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey(keyResult.data.publicKey),
    });
  }

  await savePushSubscription(subscription);
  setPushReminderState(true, "Due-date reminders are enabled on this device.");
}

async function disablePushReminders() {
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
  setPushReminderState(false, "Due-date reminders are disabled on this device.");
}

function localDateTimeValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function renderTask(task) {
  const dueDate = task.dueDate
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(task.dueDate))
    : "No due date";
  const attachmentActions = task.attachment && task.attachment.storedName
    ? `<button type="button" class="task-action" data-action="download-attachment" data-id="${task._id}">Download file</button>
       <button type="button" class="task-action danger" data-action="delete-attachment" data-id="${task._id}">Remove file</button>`
    : `<label class="task-action" for="attachment-${task._id}">＋ Attach file</label>
       <input class="task-file-input" type="file" id="attachment-${task._id}" data-id="${task._id}" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.jpg,.jpeg,.png">`;

  return `
    <article class="task-card">
      <div>
        <div class="task-title-row">
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
          <span class="task-badge status-${statusClass(task.status)}">${escapeHtml(task.status)}</span>
          <span class="task-badge priority-${task.priority.toLowerCase()}">${escapeHtml(task.priority)} priority</span>
        </div>
        ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ""}
        <div class="task-meta">
          <span>▤ ${escapeHtml(task.subject)}</span>
          <span>◷ Due ${escapeHtml(dueDate)}</span>
          ${task.attachment && task.attachment.originalName ? `<span>📎 ${escapeHtml(task.attachment.originalName)}</span>` : ""}
        </div>
      </div>
      <div class="task-actions">
        <button type="button" class="task-action" data-action="edit" data-id="${task._id}">Edit</button>
        <button type="button" class="task-action danger" data-action="delete" data-id="${task._id}">Delete</button>
        ${attachmentActions}
      </div>
    </article>`;
}

async function loadTasks() {
  const params = new URLSearchParams();
  const search = document.getElementById("search").value.trim();
  const status = document.getElementById("statusFilter").value;
  const priority = document.getElementById("priorityFilter").value;

  if (search) params.set("search", search);
  if (status) params.set("status", status);
  if (priority) params.set("priority", priority);
  params.set("sort", document.getElementById("sort").value);
  params.set("order", "asc");
  params.set("limit", "100");

  try {
    const result = await apiRequest(`/tasks?${params}`);
    const tasks = result.data.tasks;
    document.getElementById("taskList").innerHTML = tasks.length
      ? tasks.map(renderTask).join("")
      : `<div class="empty-state"><strong>No tasks found</strong><p>Try changing your filters or add a new task.</p></div>`;

    document.getElementById("boardCount").textContent = result.data.pagination.total;
    document.getElementById("totalCount").textContent = tasks.length;
    document.getElementById("pendingCount").textContent = tasks.filter((task) => task.status === "Pending").length;
    document.getElementById("progressCount").textContent = tasks.filter((task) => task.status === "In Progress").length;
    document.getElementById("completedCount").textContent = tasks.filter((task) => task.status === "Completed").length;
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

function openEditor(task) {
  document.getElementById("taskId").value = task._id;
  document.getElementById("title").value = task.title;
  document.getElementById("description").value = task.description || "";
  document.getElementById("subject").value = task.subject;
  document.getElementById("priority").value = task.priority;
  document.getElementById("status").value = task.status;
  document.getElementById("dueDate").value = localDateTimeValue(task.dueDate);
  document.getElementById("editorTitle").textContent = "Edit task";
  document.getElementById("taskSubmit").textContent = "Save changes";
  taskEditor.open = true;
  taskEditor.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById("title").focus({ preventScroll: true });
}

function resetTaskForm() {
  taskForm.reset();
  document.getElementById("taskId").value = "";
  document.getElementById("editorTitle").textContent = "Create a task";
  document.getElementById("taskSubmit").textContent = "Create task";
}

async function editTask(id) {
  showMessage("");
  try {
    const result = await apiRequest(`/tasks/${id}`);
    openEditor(result.data.task);
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = document.getElementById("taskId").value;
  const body = {
    title: document.getElementById("title").value.trim(),
    description: document.getElementById("description").value.trim(),
    subject: document.getElementById("subject").value.trim(),
    priority: document.getElementById("priority").value,
    status: document.getElementById("status").value,
    dueDate: new Date(document.getElementById("dueDate").value).toISOString(),
  };
  const submitButton = document.getElementById("taskSubmit");
  submitButton.disabled = true;
  submitButton.textContent = id ? "Saving..." : "Creating...";

  try {
    const result = await apiRequest(id ? `/tasks/${id}` : "/tasks", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(body),
    });
    resetTaskForm();
    taskEditor.open = false;
    showMessage(result.message || (id ? "Task updated successfully." : "Task created successfully."));
    await loadTasks();
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
    submitButton.textContent = id ? "Save changes" : "Create task";
  } finally {
    submitButton.disabled = false;
  }
});

async function deleteTask(id) {
  if (!window.confirm("Delete this task? This cannot be undone.")) return;
  try {
    const result = await apiRequest(`/tasks/${id}`, { method: "DELETE" });
    showMessage(result.message || "Task deleted successfully.");
    await loadTasks();
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

async function uploadAttachment(id, file) {
  const formData = new FormData();
  formData.append("attachment", file);
  try {
    const result = await apiRequest(`/tasks/${id}/attachment`, { method: "POST", body: formData });
    showMessage(result.message || "Attachment uploaded successfully.");
    await loadTasks();
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

async function downloadAttachment(id) {
  try {
    const token = sessionStorage.getItem("taskflowToken");
    const response = await fetch(`${API_BASE_URL}/tasks/${id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const error = await response.json();
      throw error;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "task-attachment";
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

async function deleteAttachment(id) {
  if (!window.confirm("Remove this attachment?")) return;
  try {
    const result = await apiRequest(`/tasks/${id}/attachment`, { method: "DELETE" });
    showMessage(result.message || "Attachment removed.");
    await loadTasks();
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

async function exportTasks() {
  try {
    const token = sessionStorage.getItem("taskflowToken");
    const response = await fetch(`${API_BASE_URL}/tasks/export/csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw await response.json();
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "taskflow-tasks.csv";
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    showMessage(apiErrorMessage(error), "error");
  }
}

document.getElementById("taskList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  if (action === "edit") await editTask(id);
  if (action === "delete") await deleteTask(id);
  if (action === "download-attachment") await downloadAttachment(id);
  if (action === "delete-attachment") await deleteAttachment(id);
});

document.getElementById("taskList").addEventListener("change", (event) => {
  if (event.target.matches(".task-file-input") && event.target.files.length) {
    uploadAttachment(event.target.dataset.id, event.target.files[0]);
  }
});

document.getElementById("openTaskForm").addEventListener("click", () => {
  resetTaskForm();
  taskEditor.open = true;
  taskEditor.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById("title").focus({ preventScroll: true });
});
document.getElementById("closeTaskForm").addEventListener("click", () => {
  taskEditor.open = false;
});
document.getElementById("taskCancel").addEventListener("click", () => {
  resetTaskForm();
  taskEditor.open = false;
});
document.getElementById("exportButton").addEventListener("click", exportTasks);
document.getElementById("logoutButton").addEventListener("click", logout);
pushReminderButton.addEventListener("click", async () => {
  pushReminderButton.disabled = true;
  pushReminderStatus.textContent = "Updating notification settings...";
  pushReminderStatus.classList.remove("error");

  try {
    if (pushReminderButton.dataset.enabled === "true") {
      await disablePushReminders();
    } else {
      await enablePushReminders();
    }
  } catch (error) {
    setPushReminderState(false, apiErrorMessage(error), true);
  }
});
document.getElementById("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadTasks, 300);
});
document.getElementById("statusFilter").addEventListener("change", loadTasks);
document.getElementById("priorityFilter").addEventListener("change", loadTasks);
document.getElementById("sort").addEventListener("change", loadTasks);

loadPushReminderState();
loadTasks();
