// Dashboard State Management
let appConfig = {};
let fetchedData = { depots: [], vehicles: [] };
let solverResult = null;
let formattedPayload = null;

// DOM Elements
const configForm = document.getElementById('config-form');
const authStatusBadge = document.getElementById('auth-status');
const consoleOutput = document.getElementById('console-output');
const clearConsoleBtn = document.getElementById('clear-console-btn');
const toggleConfigBtn = document.getElementById('toggle-config-btn');

// Buttons
const btnRegister = document.getElementById('btn-register');
const btnAuth = document.getElementById('btn-auth');
const btnFetch = document.getElementById('btn-fetch');
const btnSolve = document.getElementById('btn-solve');
const btnSubmit = document.getElementById('btn-submit');
const copyPayloadBtn = document.getElementById('copy-payload-btn');

// Tab buttons & panes
const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanes = document.querySelectorAll('.tab-pane');

// Table elements
const depotsTable = document.getElementById('depots-table').querySelector('tbody');
const vehiclesTable = document.getElementById('vehicles-table').querySelector('tbody');
const depotsCountSpan = document.getElementById('depots-count');
const vehiclesCountSpan = document.getElementById('vehicles-count');

// Stats and visualizer elements
const statTotalImpact = document.getElementById('stat-total-impact');
const statAllocatedTasks = document.getElementById('stat-allocated-tasks');
const statTimeElapsed = document.getElementById('stat-time-elapsed');
const allocationsContainer = document.getElementById('allocations-container');
const payloadCodeBlock = document.getElementById('payload-code-block');

// Toast Notification
const toast = document.getElementById('toast-notification');
const toastMessage = toast.querySelector('.toast-message');

// Initialize Dashboard
document.addEventListener('DOMContentLoaded', () => {
    loadConfig();
    setupEventListeners();
});

// Load configuration from local server
async function loadConfig() {
    log('system', 'Loading configuration...');
    try {
        const response = await fetch('/api/config');
        appConfig = await response.json();
        populateConfigForm(appConfig);
        updateWorkflowStepsState();
        log('success', 'Configuration loaded.');
    } catch (error) {
        log('error', `Failed to load configuration: ${error.message}`);
    }
}

// Populate form inputs
function populateConfigForm(config) {
    for (const key in config) {
        const input = document.getElementById(key);
        if (input) {
            input.value = config[key];
        }
    }
}

// Setup all event listeners
function setupEventListeners() {
    // Config Form Submit
    configForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        log('system', 'Saving configuration...');
        const updatedConfig = {};
        const inputs = configForm.querySelectorAll('input, select');
        inputs.forEach(input => {
            updatedConfig[input.id] = input.value;
        });

        try {
            const response = await fetch('/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedConfig)
            });
            const data = await response.json();
            if (data.success) {
                appConfig = data.config;
                showToast('Configuration saved successfully!');
                log('success', 'Configuration saved to config.json.');
                updateWorkflowStepsState();
            } else {
                log('error', 'Failed to save configuration.');
            }
        } catch (error) {
            log('error', `Error saving config: ${error.message}`);
        }
    });

    // Workflow buttons
    btnRegister.addEventListener('click', runRegistration);
    btnAuth.addEventListener('click', runAuthentication);
    btnFetch.addEventListener('click', runFetchData);
    btnSolve.addEventListener('click', runSolver);
    btnSubmit.addEventListener('click', runSubmission);

    // Copy solution payload
    copyPayloadBtn.addEventListener('click', () => {
        if (!formattedPayload) {
            showToast('No payload computed to copy!', true);
            return;
        }
        navigator.clipboard.writeText(JSON.stringify(formattedPayload, null, 2));
        showToast('Payload copied to clipboard!');
        log('info', 'JSON payload copied to clipboard.');
    });

    // Clear console output
    clearConsoleBtn.addEventListener('click', () => {
        consoleOutput.innerHTML = '';
        log('system', 'Console cleared.');
    });

    // Toggle credentials panel
    toggleConfigBtn.addEventListener('click', () => {
        configForm.classList.toggle('hidden-panel');
        const icon = toggleConfigBtn.querySelector('i');
        if (configForm.classList.contains('hidden-panel')) {
            configForm.style.display = 'none';
            icon.className = 'fa-solid fa-chevron-down';
        } else {
            configForm.style.display = 'grid';
            icon.className = 'fa-solid fa-chevron-up';
        }
    });

    // Tab buttons switching
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            
            // Toggle active buttons
            tabButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Toggle active panes
            tabPanes.forEach(pane => {
                if (pane.id === tabId) {
                    pane.classList.add('active');
                } else {
                    pane.classList.remove('active');
                }
            });
        });
    });
}

// Log line helper
function log(type, message) {
    const time = new Date().toLocaleTimeString();
    const line = document.createElement('div');
    line.className = `console-line ${type}`;
    line.innerHTML = `<span style="color: #475569">[${time}]</span> ${message}`;
    consoleOutput.appendChild(line);
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
}

// Toast helper
function showToast(message, isError = false) {
    toastMessage.textContent = message;
    const icon = toast.querySelector('.toast-icon');
    if (isError) {
        toast.style.borderColor = 'var(--danger)';
        icon.className = 'fa-solid fa-circle-exclamation toast-icon';
        icon.style.color = 'var(--danger)';
    } else {
        toast.style.borderColor = 'var(--primary)';
        icon.className = 'fa-solid fa-circle-info toast-icon';
        icon.style.color = 'var(--primary)';
    }
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Update step statuses based on current configuration credentials
function updateWorkflowStepsState() {
    // Check Status 
    const hasCredentials = appConfig.name && appConfig.email && appConfig.rollNo && appConfig.accessCode;
    const hasClientKeys = appConfig.clientID && appConfig.clientSecret;
    const hasToken = appConfig.token;
    const hasData = fetchedData.depots.length > 0 && fetchedData.vehicles.length > 0;
    const hasSolution = solverResult !== null;

    // Status Badge updating
    if (hasToken) {
        authStatusBadge.className = 'status-badge green';
        authStatusBadge.querySelector('.dot').className = 'dot green';
        authStatusBadge.querySelector('.text').textContent = 'Authorized';
    } else if (hasClientKeys) {
        authStatusBadge.className = 'status-badge amber';
        authStatusBadge.querySelector('.dot').className = 'dot amber';
        authStatusBadge.querySelector('.text').textContent = 'Registered';
    } else {
        authStatusBadge.className = 'status-badge red';
        authStatusBadge.querySelector('.dot').className = 'dot red';
        authStatusBadge.querySelector('.text').textContent = 'Disconnected';
    }

    // Step 1: Register (Always enabled if config form is saved)
    const stepRegister = document.getElementById('step-register');
    if (hasClientKeys) {
        stepRegister.className = 'step-item completed-step';
    } else {
        stepRegister.className = 'step-item active-step';
    }

    // Step 2: Authenticate
    const stepAuth = document.getElementById('step-auth');
    if (hasClientKeys) {
        stepAuth.classList.remove('disabled');
        btnAuth.removeAttribute('disabled');
        if (hasToken) {
            stepAuth.className = 'step-item completed-step';
        } else {
            stepAuth.className = 'step-item active-step';
        }
    } else {
        stepAuth.className = 'step-item disabled';
        btnAuth.setAttribute('disabled', 'true');
    }

    // Step 3: Fetch Data
    const stepFetch = document.getElementById('step-fetch');
    if (hasToken) {
        stepFetch.classList.remove('disabled');
        btnFetch.removeAttribute('disabled');
        if (hasData) {
            stepFetch.className = 'step-item completed-step';
        } else {
            stepFetch.className = 'step-item active-step';
        }
    } else {
        stepFetch.className = 'step-item disabled';
        btnFetch.setAttribute('disabled', 'true');
    }

    // Step 4: Run Solver
    const stepSolve = document.getElementById('step-solve');
    if (hasData) {
        stepSolve.classList.remove('disabled');
        btnSolve.removeAttribute('disabled');
        if (hasSolution) {
            stepSolve.className = 'step-item completed-step';
        } else {
            stepSolve.className = 'step-item active-step';
        }
    } else {
        stepSolve.className = 'step-item disabled';
        btnSolve.setAttribute('disabled', 'true');
    }

    // Step 5: Submit Solution
    const stepSubmit = document.getElementById('step-submit');
    if (hasSolution && hasToken) {
        stepSubmit.classList.remove('disabled');
        btnSubmit.removeAttribute('disabled');
        stepSubmit.className = 'step-item active-step';
    } else {
        stepSubmit.className = 'step-item disabled';
        btnSubmit.setAttribute('disabled', 'true');
    }
}

// Step 1: Register client on evaluation service
async function runRegistration() {
    log('system', 'Initiating registration with AffordMed server...');
    btnRegister.setAttribute('disabled', 'true');
    try {
        const response = await fetch('/api/register', { method: 'POST' });
        const data = await response.json();
        if (data.success) {
            log('success', `Registration successful!`);
            log('info', `Client ID: ${data.data.clientID}`);
            log('info', `Client Secret: ${data.data.clientSecret}`);
            showToast('Registration Successful!');
            await loadConfig(); // Reload updated keys
        } else {
            log('error', `Registration failed: ${JSON.stringify(data.error)}`);
            showToast('Registration Failed', true);
        }
    } catch (error) {
        log('error', `Connection error during registration: ${error.message}`);
    } finally {
        btnRegister.removeAttribute('disabled');
    }
}

// Step 2: Get Auth token
async function runAuthentication() {
    log('system', 'Requesting authorization token...');
    btnAuth.setAttribute('disabled', 'true');
    try {
        const response = await fetch('/api/auth', { method: 'POST' });
        const data = await response.json();
        if (data.success) {
            log('success', `Authentication successful! Token cached.`);
            log('info', `Token type: ${data.data.token_type || 'Bearer'}`);
            showToast('Authentication Successful!');
            await loadConfig(); // Reload updated token
        } else {
            log('error', `Authentication failed: ${JSON.stringify(data.error)}`);
            showToast('Authentication Failed', true);
        }
    } catch (error) {
        log('error', `Connection error during authentication: ${error.message}`);
    } finally {
        btnAuth.removeAttribute('disabled');
    }
}

// Step 3: Fetch Depots and Vehicles from remote service
async function runFetchData() {
    log('system', 'Fetching depots and vehicles data from external APIs...');
    btnFetch.setAttribute('disabled', 'true');
    try {
        const response = await fetch('/api/fetch-data', { method: 'POST' });
        const data = await response.json();
        if (data.success) {
            fetchedData.depots = data.depots;
            fetchedData.vehicles = data.vehicles;
            log('success', `Successfully fetched ${fetchedData.depots.length} depots and ${fetchedData.vehicles.length} tasks.`);
            
            // Populate Tables
            populateInputTables();
            showToast('Data fetched successfully!');
            updateWorkflowStepsState();
            
            // Switch to input data tab
            document.querySelector('.tab-btn[data-tab="tab-data"]').click();
        } else {
            log('error', `Failed to fetch data: ${JSON.stringify(data.error)}`);
            showToast('Failed to fetch data', true);
        }
    } catch (error) {
        log('error', `Connection error during data fetch: ${error.message}`);
    } finally {
        btnFetch.removeAttribute('disabled');
    }
}

// Render data lists into tables
function populateInputTables() {
    // Depots Table
    depotsCountSpan.textContent = fetchedData.depots.length;
    depotsTable.innerHTML = '';
    if (fetchedData.depots.length === 0) {
        depotsTable.innerHTML = '<tr><td colspan="2" class="placeholder-row">No depots available.</td></tr>';
    } else {
        fetchedData.depots.forEach(d => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>Depot #${d.ID}</strong></td>
                <td>${d.MechanicHours} Hours</td>
            `;
            depotsTable.appendChild(tr);
        });
    }

    // Vehicles Table
    vehiclesCountSpan.textContent = fetchedData.vehicles.length;
    vehiclesTable.innerHTML = '';
    if (fetchedData.vehicles.length === 0) {
        vehiclesTable.innerHTML = '<tr><td colspan="3" class="placeholder-row">No tasks available.</td></tr>';
    } else {
        fetchedData.vehicles.forEach(v => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><code style="font-family: var(--font-mono)">${v.TaskID.substring(0, 8)}...</code></td>
                <td>${v.Duration} Hours</td>
                <td><span style="color: var(--accent); font-weight: 700">+${v.Impact}</span></td>
            `;
            vehiclesTable.appendChild(tr);
        });
    }
}

// Step 4: Run branch and bound Multiple Knapsack solver
async function runSolver() {
    log('system', 'Running Multiple Knapsack Optimizer...');
    btnSolve.setAttribute('disabled', 'true');
    try {
        const response = await fetch('/api/solve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fetchedData)
        });
        const data = await response.json();
        if (data.success) {
            solverResult = data.solverResult;
            formattedPayload = data.formattedPayload;
            
            log('success', `Solver finished. Total Optimized Impact: ${solverResult.totalImpact}`);
            log('info', `Algorithm used: ${solverResult.solverInfo.algorithm}`);
            log('info', `Nodes visited: ${solverResult.solverInfo.nodesVisited} | Solver execution time: ${solverResult.solverInfo.timeElapsedMs} ms`);

            // Update stats
            statTotalImpact.textContent = solverResult.totalImpact;
            
            const allocatedCount = fetchedData.vehicles.length - solverResult.unassignedTasks.length;
            statAllocatedTasks.textContent = `${allocatedCount} / ${fetchedData.vehicles.length}`;
            statTimeElapsed.textContent = `${solverResult.solverInfo.timeElapsedMs} ms`;

            // Render Allocations visual cards
            renderAllocationsVisualizer();

            // Display payload
            payloadCodeBlock.textContent = JSON.stringify(formattedPayload, null, 2);

            showToast('Optimal assignment computed!');
            updateWorkflowStepsState();

            // Switch to visualizer tab
            document.querySelector('.tab-btn[data-tab="tab-visualizer"]').click();
        } else {
            log('error', `Solver failed: ${data.error}`);
            showToast('Solver execution failed', true);
        }
    } catch (error) {
        log('error', `Error executing solver: ${error.message}`);
    } finally {
        btnSolve.removeAttribute('disabled');
    }
}

// Render dynamic visual layout of depot capacities and assigned tasks
function renderAllocationsVisualizer() {
    allocationsContainer.innerHTML = '';
    
    solverResult.depots.forEach(depot => {
        const percentage = Math.min(100, Math.round((depot.UsedHours / depot.MaxHours) * 100));
        
        const card = document.createElement('div');
        card.className = 'depot-allocation-card';
        
        // Header
        const header = document.createElement('div');
        header.className = 'depot-info-header';
        header.innerHTML = `
            <div class="depot-title">
                <i class="fa-solid fa-warehouse" style="color: var(--primary)"></i>
                Depot #${depot.ID} <span>${depot.Tasks.length} Tasks</span>
            </div>
            <div class="depot-stats">
                Used: <strong>${depot.UsedHours}h</strong> / ${depot.MaxHours}h (${percentage}%)
            </div>
        `;
        card.appendChild(header);

        // Progress Bar
        const progressContainer = document.createElement('div');
        progressContainer.className = 'progress-bar-container';
        
        const fill = document.createElement('div');
        fill.className = 'progress-bar-fill';
        fill.style.width = '0%'; // Start at 0 for animation trigger
        if (depot.UsedHours > depot.MaxHours) {
            fill.classList.add('overloaded');
        }
        progressContainer.appendChild(fill);
        card.appendChild(progressContainer);

        // Tasks Pills Container
        const pillsContainer = document.createElement('div');
        pillsContainer.className = 'assigned-tasks-pills';
        
        if (depot.Tasks.length === 0) {
            pillsContainer.innerHTML = '<span style="font-size: 0.8rem; color: var(--text-secondary); font-style: italic">No tasks assigned.</span>';
        } else {
            depot.Tasks.forEach(task => {
                const pill = document.createElement('div');
                pill.className = 'task-pill';
                pill.title = `Task ID: ${task.TaskID}`;
                pill.innerHTML = `
                    <i class="fa-solid fa-screwdriver-wrench" style="color: var(--primary)"></i>
                    <span class="pill-id">${task.TaskID.substring(0, 8)}...</span>
                    <span class="pill-dur">${task.Duration}h</span>
                    <span class="pill-imp">+${task.Impact}</span>
                `;
                pillsContainer.appendChild(pill);
            });
        }
        card.appendChild(pillsContainer);
        allocationsContainer.appendChild(card);

        // Trigger transition width in next frame for smooth visualization load
        setTimeout(() => {
            fill.style.width = `${percentage}%`;
        }, 50);
    });

    // Append unassigned tasks card if any exist
    if (solverResult.unassignedTasks.length > 0) {
        const unassignedCard = document.createElement('div');
        unassignedCard.className = 'depot-allocation-card';
        unassignedCard.style.borderColor = 'rgba(239, 68, 68, 0.15)';
        unassignedCard.style.background = 'rgba(239, 68, 68, 0.02)';

        unassignedCard.innerHTML = `
            <div class="depot-info-header">
                <div class="depot-title" style="color: var(--danger)">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                    Unassigned Tasks <span>${solverResult.unassignedTasks.length} Tasks</span>
                </div>
                <div class="depot-stats" style="color: var(--danger)">
                    Impact Lost: <strong>-${solverResult.unassignedTasks.reduce((sum, t) => sum + int(t.Impact), 0)}</strong>
                </div>
            </div>
            <div class="assigned-tasks-pills">
                ${solverResult.unassignedTasks.map(task => `
                    <div class="task-pill" style="border-color: rgba(239, 68, 68, 0.15)">
                        <i class="fa-solid fa-xmark" style="color: var(--danger)"></i>
                        <span class="pill-id">${task.TaskID.substring(0, 8)}...</span>
                        <span class="pill-dur">${task.Duration}h</span>
                        <span class="pill-imp" style="color: var(--danger)">+${task.Impact}</span>
                    </div>
                `).join('')}
            </div>
        `;
        allocationsContainer.appendChild(unassignedCard);
    }
}

// helper for safe int parsing
function int(val) {
    return parseInt(val) || 0;
}

// Step 5: Submit computed formatted solution back to AffordMed server
async function runSubmission() {
    if (!formattedPayload) {
        log('error', 'Cannot submit: No solution has been computed yet.');
        return;
    }
    
    log('system', 'Submitting computed allocation payload to external API...');
    btnSubmit.setAttribute('disabled', 'true');
    try {
        const response = await fetch('/api/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ payload: formattedPayload })
        });
        const data = await response.json();
        if (data.success) {
            log('success', 'SUBMISSION SUCCESSFUL!');
            log('success', `Response: ${JSON.stringify(data.data)}`);
            showToast('Solution Submitted Successfully!');
        } else {
            log('error', `Submission failed: ${JSON.stringify(data.error)}`);
            showToast('Submission Failed', true);
        }
    } catch (error) {
        log('error', `Connection error during submission: ${error.message}`);
    } finally {
        btnSubmit.removeAttribute('disabled');
    }
}
