const path = require("path");
const express = require("express");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

const PRIORITIES = ["low", "medium", "high"];
const STATUSES = ["pending", "in_progress", "done"];

app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());

// Общая проверка для создания и изменения задачи
function validate({ title, description, priority, status }) {
    if (typeof title !== "string" || !title.trim()) return "Введите название задачи";
    if (typeof description !== "string" && description !== null) return "Неверное описание";
    if (!PRIORITIES.includes(priority)) return "Неверный приоритет";
    if (!STATUSES.includes(status)) return "Неверный статус";
    return null;
}

// Проверяет данные и сохраняет их переданной функцией
function saveTask(res, data, save, successCode) {
    const error = validate(data);
    if (error) return res.status(400).json({ error });
    res.status(successCode).json(save({ ...data, title: data.title.trim() }));
}

// Поиск задачи по :id для всех маршрутов с этим параметром
app.param("id", (req, res, next, id) => {
    req.task = /^\d{1,15}$/.test(id) ? db.getTask(Number(id)) : undefined;
    if (!req.task) return res.status(404).json({ error: "Задача не найдена" });
    next();
});

app.get("/api/tasks", (req, res) => {
    const { status = null, priority = null, sort = "desc" } = req.query;
    if (status !== null && !STATUSES.includes(status)) {
        return res.status(400).json({ error: "Неверный статус" });
    }
    if (priority !== null && !PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: "Неверный приоритет" });
    }
    if (!["asc", "desc"].includes(sort)) {
        return res.status(400).json({ error: "Неверный порядок сортировки" });
    }
    res.json(db.getTasks({ status, priority, sort }));
});

// Должен стоять раньше /api/tasks/:id
app.get("/api/tasks/stats", (req, res) => {
    res.json(db.getStats());
});

app.get("/api/tasks/:id", (req, res) => {
    res.json(req.task);
});

app.post("/api/tasks", (req, res) => {
    const { title, description = null, priority = "medium", status = "pending" } = req.body || {};
    saveTask(res, { title, description, priority, status }, db.createTask, 201);
});

app.put("/api/tasks/:id", (req, res) => {
    // Поля, которых нет в запросе, остаются прежними
    const { title, description, priority, status } = { ...req.task, ...req.body };
    const data = { title, description, priority, status };
    saveTask(res, data, (task) => db.updateTask(req.task.id, task), 200);
});

app.delete("/api/tasks/:id", (req, res) => {
    db.deleteTask(req.task.id);
    res.status(204).end();
});

app.use((req, res) => {
    res.status(404).json({ error: "Адрес не найден" });
});

app.use((err, req, res, next) => {
    if (err.status >= 400 && err.status < 500) {
        return res.status(err.status).json({ error: "Неверный запрос" });
    }
    console.error(err);
    res.status(500).json({ error: "Ошибка на сервере. Попробуйте позже" });
});

app.listen(PORT, () => console.log(`Сервер запущен: http://localhost:${PORT}`));
