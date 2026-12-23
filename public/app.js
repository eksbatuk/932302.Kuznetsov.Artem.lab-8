const PRIORITY_NAMES = { low: "Низкий", medium: "Средний", high: "Высокий" };
const STATUS_NAMES = { pending: "Ожидает", in_progress: "В работе", done: "Выполнена" };

const $ = (selector) => document.querySelector(selector);

const list = $("#tasks");
const dialog = $("#dialog");
const form = $("#form");
const listError = $("#list-error");
const formError = $("#form-error");

// id редактируемой задачи, null при создании новой
let editedId = null;

// Единая функция запросов: превращает любые ошибки в понятные сообщения
async function api(url, method = "GET", body) {
    let response;
    try {
        response = await fetch(url, {
            method,
            headers: body && { "Content-Type": "application/json" },
            body: body && JSON.stringify(body)
        });
    } catch {
        throw new Error("Нет связи с сервером");
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok || data === null) {
        throw new Error(data?.error || `Ошибка сервера (${response.status})`);
    }
    return data;
}

function createElement(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    return element;
}

function createButton(text, action, task) {
    const button = createElement("button", text);
    button.type = "button";
    button.dataset.action = action;
    button.dataset.id = task.id;
    button.setAttribute("aria-label", `${text} задачу «${task.title}»`);
    return button;
}

function createTaskItem(task) {
    const item = createElement("li", "");
    const article = createElement("article", "", `task ${task.priority}`);
    // SQLite хранит время в UTC
    const date = new Date(task.created_at.replace(" ", "T") + "Z");
    const actions = createElement("div", "", "actions");
    actions.append(createButton("Изменить", "edit", task), createButton("Удалить", "delete", task));
    article.append(
        createElement("h3", task.title),
        createElement("p", task.description || ""),
        createElement("p", `Приоритет: ${PRIORITY_NAMES[task.priority]}`),
        createElement("p", `Статус: ${STATUS_NAMES[task.status]}`),
        createElement("p", `Создана: ${date.toLocaleString("ru-RU")}`),
        actions
    );
    item.append(article);
    return item;
}

// Обновляет список и индикатор прогресса
async function loadTasks() {
    const params = new URLSearchParams({ sort: $("#sort").value });
    const status = $("#filter-status").value;
    const priority = $("#filter-priority").value;
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);

    try {
        const [tasks, stats] = await Promise.all([
            api(`/api/tasks?${params}`),
            api("/api/tasks/stats")
        ]);
        list.replaceChildren(...tasks.map(createTaskItem));
        $("#empty").hidden = tasks.length > 0;
        $("#progress-text").textContent = `Выполнено ${stats.done} из ${stats.total}`;
        $("#progress").max = stats.total || 1;
        $("#progress").value = stats.done;
        listError.textContent = "";
    } catch (error) {
        listError.textContent = error.message;
    }
}

function openDialog(task) {
    editedId = task?.id ?? null;
    form.reset();
    formError.textContent = "";
    $("#dialog-title").textContent = task ? "Редактирование задачи" : "Новая задача";
    if (task) {
        for (const name of ["title", "description", "priority", "status"]) {
            form.elements[name].value = task[name] ?? "";
        }
    }
    dialog.showModal();
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.title.trim()) {
        formError.textContent = "Введите название задачи";
        form.elements.title.focus();
        return;
    }
    const saveButton = form.querySelector("[type=submit]");
    saveButton.disabled = true;   // защита от повторной отправки
    try {
        const id = editedId;
        await api(id ? `/api/tasks/${id}` : "/api/tasks", id ? "PUT" : "POST", data);
        dialog.close();
        await loadTasks();
        // После перерисовки списка возвращаем фокус на прежнее место
        (list.querySelector(`[data-action="edit"][data-id="${id}"]`) || $("#add-btn")).focus();
    } catch (error) {
        formError.textContent = error.message;
    } finally {
        saveButton.disabled = false;
    }
});

// Один обработчик на весь список вместо обработчика на каждой кнопке
list.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const url = `/api/tasks/${button.dataset.id}`;
    try {
        if (button.dataset.action === "edit") {
            openDialog(await api(url));
        } else {
            await api(url, "DELETE");
            await loadTasks();
            $("#add-btn").focus();
        }
    } catch (error) {
        await loadTasks();
        listError.textContent = error.message;
    }
});

$("#add-btn").addEventListener("click", () => openDialog());
$("#cancel-btn").addEventListener("click", () => dialog.close());
$(".filters").addEventListener("change", loadTasks);

loadTasks();
