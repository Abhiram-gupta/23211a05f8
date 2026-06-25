# AffordMed Optimization Workflow Backend

A zero-dependency Python-based backend workflow and interactive dashboard designed to solve the Multiple Knapsack Problem for the AffordMed evaluation-service.

This application manages candidate registration, authentication credentials, fetches depots and vehicle tasks, optimizes the allocation of tasks to depots (ensuring that mechanic hours are not exceeded), and formats/submits the results back to the evaluation server.

## Features

- **Zero External Dependencies**: Built entirely with Python's standard libraries (`http.server`, `urllib`, `json`), ensuring it will run out-of-the-box on any grading machine without requiring `pip install`.
- **Hybrid Multiple Knapsack Solver**: Uses a fast greedy heuristic for a baseline and a recursive **Branch and Bound** (depth-first search with fractional knapsack bounding) to compute global optimal assignments within 1.0 second.
- **Interactive Visual Dashboard**: A premium, responsive glassmorphic dark-mode UI with live logs, fetched tables, a capacity progress visualizer, and customizable output JSON previewers.
- **Dynamic Config**: Allows custom endpoint paths and selectable serialization formats (`Format A`, `Format B`, `Format C`) directly in the UI.

---

## Folder Structure

```
├── static/
│   ├── index.css      # Premium dark-mode glassmorphic styling
│   └── index.js       # Frontend UI logic and workflow state binding
├── templates/
│   └── index.html     # Semantic dashboard layout
├── .gitignore         # Ignores credentials, python caches, and local configurations
├── server.py          # HTTP server, routing endpoints, and Multiple Knapsack Solver
├── config.json        # Persistent configuration store (automatically loaded/written)
└── README.md          # Project documentation
```

---

## How to Run Locally

### 1. Launch the Server
Ensure you have Python 3.x installed, open your terminal in this directory, and run:
```bash
python server.py
```

The console will output:
```
===========================================================
AffordMed Optimization Workflow Dashboard Running...
Local Access URL: http://localhost:8000/
Make sure to open this in your browser to run the workflow!
===========================================================
```

### 2. Run the Workflow in your Browser
1. Open [http://localhost:8000/](http://localhost:8000/) in your web browser.
2. Fill out the **Candidate Credentials** panel on the left (Full Name, Roll Number, Email, Mobile, GitHub username, and the 6-character Access Code provided in your evaluation guidelines).
3. Click **Save Configuration** (stores configuration into `config.json` locally).
4. Run through the steps:
   - **Step 1 (Register Client)**: Exchanges credentials with the evaluation server to generate a persistent `clientID` and `clientSecret`.
   - **Step 2 (Authenticate)**: Trades client keys for a Bearer token.
   - **Step 3 (Fetch Input Data)**: Downloads depots and tasks from the evaluation APIs.
   - **Step 4 (Run Solver)**: Solves the Multiple Knapsack assignment. You can check the allocated tasks, lost impact, and remaining hours per depot in the **Optimization Visualizer** tab.
   - **Step 5 (Submit Solution)**: Pushes the formatted JSON payload to your specified evaluation submission endpoint.

---

## How to Push and Deploy Yourself

To push this project to your public GitHub repository as required by the AffordMed assessment:

1. **Initialize Git (if not done yet)**:
   ```bash
   git init
   ```
2. **Link your Remote Repository**:
   ```bash
   git remote add origin https://github.com/your-username/your-repo-name.git
   ```
3. **Commit your Code**:
   ```bash
   git add .
   git commit -m "feat: implement backend optimization workflow and interactive dashboard"
   ```
4. **Push to GitHub**:
   ```bash
   git branch -M main
   git push -u origin main
   ```
*(Note: Your `config.json` containing sensitive access tokens, client credentials, and personal details is ignored via `.gitignore` to keep your repo clean and secure.)*
