const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const db = new DatabaseSync(path.join(__dirname, "tasks.db"));

// CHECK не даёт записать в priority и status значения не из списка
db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        priority TEXT CHECK(priority IN ('low','medium','high')),
        status TEXT CHECK(status IN ('pending','in_progress','done')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

function getTasks({ status, priority, sort }) {
    // Направление сортировки нельзя передать через ?, поэтому выбирается из двух вариантов
    const order = sort === "asc" ? "ASC" : "DESC";
    // Если фильтр не задан (NULL), условие "? IS NULL" истинно и строки не отсеиваются.
    // Сортировка по id нужна для задач, созданных в одну секунду
    return db.prepare(`
        SELECT * FROM tasks
        WHERE (? IS NULL OR status = ?)
          AND (? IS NULL OR priority = ?)
        ORDER BY created_at ${order}, id ${order}
    `).all(status, status, priority, priority);
}

function getStats() {
    // Выражение status = 'done' равно 1 или 0, поэтому SUM считает выполненные задачи.
    // COALESCE заменяет NULL на 0, когда таблица пуста
    return db.prepare(`
        SELECT COUNT(*) AS total, COALESCE(SUM(status = 'done'), 0) AS done FROM tasks
    `).get();
}

function getTask(id) {
    return db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
}

function createTask({ title, description, priority, status }) {
    const result = db
        .prepare("INSERT INTO tasks (title, description, priority, status) VALUES (?, ?, ?, ?)")
        .run(title, description, priority, status);
    return getTask(result.lastInsertRowid);
}

function updateTask(id, { title, description, priority, status }) {
    db.prepare("UPDATE tasks SET title = ?, description = ?, priority = ?, status = ? WHERE id = ?")
        .run(title, description, priority, status, id);
    return getTask(id);
}

function deleteTask(id) {
    db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
}

module.exports = { getTasks, getStats, getTask, createTask, updateTask, deleteTask };
