// Supabase Config
const SUPABASE_URL = 'https://pvrikbukuuiytidosffk.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB2cmlrYnVrdXVpeXRpZG9zZmZrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM1NDA3ODAsImV4cCI6MjA3OTExNjc4MH0.tsI9jgwZkIWezY8ayISDp1s2W83222qsBLFKop4lesQ';

const headers = {
    'apikey': SUPABASE_KEY,
    'Authorization': `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
};

// State
let tasks = [];
let draggedTask = null;

// DOM Elements
const modal = document.getElementById('taskModal');
const taskForm = document.getElementById('taskForm');
const addTaskBtn = document.getElementById('addTaskBtn');
const closeBtn = document.querySelector('.close');
const deleteBtn = document.getElementById('deleteBtn');
const modalTitle = document.getElementById('modalTitle');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadTasks();
    setupEventListeners();
    setupDragAndDrop();
});

// API Functions
async function loadTasks() {
    try {
        const response = await fetch(`${SUPABASE_URL}/rest/v1/tasks?select=*&order=created_at.desc`, { headers });
        tasks = await response.json();
        renderBoard();
        updateStats();
    } catch (error) {
        console.error('Error loading tasks:', error);
    }
}

async function createTask(task) {
    try {
        const response = await fetch(`${SUPABASE_URL}/rest/v1/tasks`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                ...task,
                created_by: task.assigned_to || 'Atlas',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
        });
        const [newTask] = await response.json();
        tasks.unshift(newTask);
        renderBoard();
        updateStats();
        return newTask;
    } catch (error) {
        console.error('Error creating task:', error);
    }
}

async function updateTask(id, updates) {
    try {
        updates.updated_at = new Date().toISOString();
        const response = await fetch(`${SUPABASE_URL}/rest/v1/tasks?id=eq.${id}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(updates)
        });
        const [updatedTask] = await response.json();
        const index = tasks.findIndex(t => t.id === id);
        if (index !== -1) tasks[index] = updatedTask;
        renderBoard();
        updateStats();
        return updatedTask;
    } catch (error) {
        console.error('Error updating task:', error);
    }
}

async function deleteTask(id) {
    try {
        await fetch(`${SUPABASE_URL}/rest/v1/tasks?id=eq.${id}`, {
            method: 'DELETE',
            headers
        });
        tasks = tasks.filter(t => t.id !== id);
        renderBoard();
        updateStats();
    } catch (error) {
        console.error('Error deleting task:', error);
    }
}

// Render Functions
function renderBoard() {
    const statuses = ['todo', 'in_progress', 'in_review', 'completed', 'blocked'];
    
    statuses.forEach(status => {
        const container = document.getElementById(`tasks-${status}`);
        const statusTasks = tasks.filter(t => t.status === status);
        
        document.getElementById(`count-${status}`).textContent = statusTasks.length;
        
        if (statusTasks.length === 0) {
            container.innerHTML = '<div class="empty-state">No tasks</div>';
            return;
        }
        
        container.innerHTML = statusTasks.map(task => `
            <div class="task-card" draggable="true" data-id="${task.id}">
                <div class="task-title">${escapeHtml(task.title)}</div>
                <div class="task-meta">
                    ${task.priority ? `<span class="tag tag-priority-${task.priority}">${task.priority}</span>` : ''}
                    ${task.domain ? `<span class="tag tag-domain">${task.domain}</span>` : ''}
                    ${task.project ? `<span class="tag tag-project">${escapeHtml(task.project)}</span>` : ''}
                    ${task.assigned_to ? `<span class="tag tag-assignee">@${task.assigned_to}</span>` : ''}
                </div>
                <div class="task-id">#${task.id}</div>
            </div>
        `).join('');
    });
    
    // Re-attach drag listeners
    document.querySelectorAll('.task-card').forEach(card => {
        card.addEventListener('dragstart', handleDragStart);
        card.addEventListener('dragend', handleDragEnd);
        card.addEventListener('click', () => openEditModal(card.dataset.id));
    });
}

function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const inProgress = tasks.filter(t => t.status === 'in_progress').length;
    const blocked = tasks.filter(t => t.status === 'blocked').length;
    
    document.getElementById('stats').innerHTML = `
        <span>📊 Total: ${total}</span>
        <span>✅ Done: ${completed}</span>
        <span>🔄 Active: ${inProgress}</span>
        ${blocked > 0 ? `<span>🚫 Blocked: ${blocked}</span>` : ''}
    `;
}

// Event Listeners
function setupEventListeners() {
    addTaskBtn.addEventListener('click', openNewModal);
    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
    
    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const taskId = document.getElementById('taskId').value;
        const taskData = {
            title: document.getElementById('title').value,
            description: document.getElementById('description').value,
            priority: document.getElementById('priority').value,
            status: document.getElementById('status').value,
            domain: document.getElementById('domain').value,
            project: document.getElementById('project').value,
            assigned_to: document.getElementById('assigned_to').value || null
        };
        
        if (taskId) {
            await updateTask(parseInt(taskId), taskData);
        } else {
            await createTask(taskData);
        }
        closeModal();
    });
    
    deleteBtn.addEventListener('click', async () => {
        const taskId = document.getElementById('taskId').value;
        if (taskId && confirm('Delete this task?')) {
            await deleteTask(parseInt(taskId));
            closeModal();
        }
    });
}

// Drag and Drop
function setupDragAndDrop() {
    document.querySelectorAll('.column').forEach(column => {
        column.addEventListener('dragover', handleDragOver);
        column.addEventListener('dragleave', handleDragLeave);
        column.addEventListener('drop', handleDrop);
    });
}

function handleDragStart(e) {
    draggedTask = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
}

function handleDragEnd(e) {
    e.target.classList.remove('dragging');
    document.querySelectorAll('.column').forEach(col => col.classList.remove('drag-over'));
}

function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drag-over');
}

function handleDragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}

async function handleDrop(e) {
    e.preventDefault();
    const column = e.currentTarget;
    column.classList.remove('drag-over');
    
    if (draggedTask) {
        const newStatus = column.dataset.status;
        const taskId = parseInt(draggedTask.dataset.id);
        await updateTask(taskId, { status: newStatus });
        draggedTask = null;
    }
}

// Modal Functions
function openNewModal() {
    modalTitle.textContent = 'New Task';
    taskForm.reset();
    document.getElementById('taskId').value = '';
    deleteBtn.style.display = 'none';
    modal.classList.add('active');
}

function openEditModal(id) {
    const task = tasks.find(t => t.id === parseInt(id));
    if (!task) return;
    
    modalTitle.textContent = `Edit Task #${task.id}`;
    document.getElementById('taskId').value = task.id;
    document.getElementById('title').value = task.title || '';
    document.getElementById('description').value = task.description || '';
    document.getElementById('priority').value = task.priority || 'medium';
    document.getElementById('status').value = task.status || 'todo';
    document.getElementById('domain').value = task.domain || 'backend';
    document.getElementById('project').value = task.project || '';
    document.getElementById('assigned_to').value = task.assigned_to || '';
    
    deleteBtn.style.display = 'block';
    modal.classList.add('active');
}

function closeModal() {
    modal.classList.remove('active');
}

// Utilities
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Auto-refresh every 30 seconds
setInterval(loadTasks, 30000);
