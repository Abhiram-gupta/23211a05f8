import http.server
import socketserver
import json
import os
import urllib.request
import urllib.error
import time

PORT = 8000
CONFIG_FILE = "config.json"
EVALUATION_SERVICE_BASE = "http://4.224.186.213/evaluation-service"

# Low-level logging helper
def log_to_evaluation_service(level, message):
    token = ""
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r") as f:
                cfg = json.load(f)
                token = cfg.get("token", "")
        except:
            pass
            
    url = f"{EVALUATION_SERVICE_BASE}/logs"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {token}" if token else "Bearer"
    }
    payload = {
        "stack": "backend",
        "level": level,
        "package": "api",
        "message": message
    }
    
    try:
        data_bytes = json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(url, method='POST', data=data_bytes, headers=headers)
        with urllib.request.urlopen(req, timeout=1.0) as response:
            pass
    except Exception:
        pass

# Load or initialize config
def load_config():
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r") as f:
                return json.load(f)
        except Exception as e:
            log_to_evaluation_service("error", f"Error loading {CONFIG_FILE}: {e}")
    # Default config
    return {
        "email": "candidate@example.com",
        "name": "Candidate Name",
        "rollNo": "ROLL123456",
        "mobileNo": "9999999999",
        "githubUsername": "candidate_github",
        "accessCode": "XXXXXX",
        "clientID": "",
        "clientSecret": "",
        "token": "",
        "submissionEndpoint": "/vehicles",
        "submissionFormat": "format_a"
    }

def save_config(config):
    try:
        with open(CONFIG_FILE, "w") as f:
            json.dump(config, f, indent=2)
    except Exception as e:
        log_to_evaluation_service("error", f"Error saving {CONFIG_FILE}: {e}")

# Multiple Knapsack Problem Solver
def solve_multiple_knapsack(depots, tasks, time_limit=1.0):
    start_time = time.time()
    
    # Filter and sort tasks by density (Impact / Duration) descending
    sorted_tasks = []
    for t in tasks:
        dur = int(t.get("Duration", 0))
        imp = int(t.get("Impact", 0))
        tid = t.get("TaskID")
        if dur > 0:
            density = imp / dur
            sorted_tasks.append((density, dur, imp, tid))
    
    sorted_tasks.sort(key=lambda x: x[0], reverse=True)
    
    # Prepare depots
    depot_ids = [d["ID"] for d in depots]
    depots_capacity = {d["ID"]: int(d["MechanicHours"]) for d in depots}
    
    # 1. Greedy Baseline heuristic
    greedy_impact = 0
    greedy_assignments = {did: [] for did in depot_ids}
    greedy_remaining = dict(depots_capacity)
    
    for density, dur, imp, tid in sorted_tasks:
        for did in depot_ids:
            if greedy_remaining[did] >= dur:
                greedy_remaining[did] -= dur
                greedy_assignments[did].append(tid)
                greedy_impact += imp
                break
                
    state = {
        "best_impact": greedy_impact,
        "best_assignments": {k: list(v) for k, v in greedy_assignments.items()},
        "nodes_visited": 0,
        "timeout": False
    }
    
    # 2. Branch and Bound Backtracking search
    def get_fractional_upper_bound(task_idx, current_caps):
        total_capacity = sum(current_caps.values())
        if total_capacity <= 0:
            return 0
        bound = 0
        cap = total_capacity
        for i in range(task_idx, len(sorted_tasks)):
            _, dur, imp, _ = sorted_tasks[i]
            if dur <= cap:
                cap -= dur
                bound += imp
            else:
                bound += imp * (cap / dur)
                break
        return bound
        
    current_caps = dict(depots_capacity)
    current_assigns = {did: [] for did in depot_ids}
    
    def search(task_idx, current_impact):
        if time.time() - start_time > time_limit:
            state["timeout"] = True
            return
            
        state["nodes_visited"] += 1
        
        # Base case
        if task_idx == len(sorted_tasks):
            if current_impact > state["best_impact"]:
                state["best_impact"] = current_impact
                state["best_assignments"] = {k: list(v) for k, v in current_assigns.items()}
            return
            
        # Pruning
        bound = get_fractional_upper_bound(task_idx, current_caps)
        if current_impact + bound <= state["best_impact"]:
            return
            
        _, dur, imp, tid = sorted_tasks[task_idx]
        
        # Try assigning to each depot
        for did in depot_ids:
            if current_caps[did] >= dur:
                current_caps[did] -= dur
                current_assigns[did].append(tid)
                
                search(task_idx + 1, current_impact + imp)
                
                current_caps[did] += dur
                current_assigns[did].pop()
                
        # Try not assigning to any depot
        search(task_idx + 1, current_impact)

    # Run optimal search if task count is small enough
    if len(sorted_tasks) < 50:
        search(0, 0)
        
    # Calculate stats
    solved_assignments = state["best_assignments"]
    solved_impact = state["best_impact"]
    
    depots_stats = []
    for d in depots:
        did = d["ID"]
        assigned = solved_assignments.get(did, [])
        # find matching task details
        assigned_tasks_details = []
        depot_dur = 0
        depot_imp = 0
        for tid in assigned:
            # find original task
            task_info = next((t for t in tasks if t.get("TaskID") == tid), None)
            if task_info:
                assigned_tasks_details.append(task_info)
                depot_dur += int(task_info.get("Duration", 0))
                depot_imp += int(task_info.get("Impact", 0))
                
        depots_stats.append({
            "ID": did,
            "MaxHours": d["MechanicHours"],
            "UsedHours": depot_dur,
            "RemainingHours": d["MechanicHours"] - depot_dur,
            "Impact": depot_imp,
            "Tasks": assigned_tasks_details
        })
        
    # Unassigned tasks
    assigned_tids = set(tid for sublist in solved_assignments.values() for tid in sublist)
    unassigned_tasks = [t for t in tasks if t.get("TaskID") not in assigned_tids]
    
    return {
        "totalImpact": solved_impact,
        "depots": depots_stats,
        "unassignedTasks": unassigned_tasks,
        "solverInfo": {
            "algorithm": "Branch and Bound (MIP)" if not state["timeout"] and len(sorted_tasks) < 50 else "Greedy Heuristic",
            "nodesVisited": state["nodes_visited"],
            "timeElapsedMs": int((time.time() - start_time) * 1000),
            "timeout": state["timeout"]
        }
    }

# Format the solution according to chosen format
def format_solution(solver_result, format_type):
    # format_type can be format_a, format_b, format_c
    if format_type == "format_a":
        # Flat list of task assignments
        # [{ "TaskID": "...", "depotId": 1 }, ...]
        payload = []
        for depot in solver_result["depots"]:
            depot_id = depot["ID"]
            for task in depot["Tasks"]:
                payload.append({
                    "TaskID": task["TaskID"],
                    "depotId": depot_id
                })
        return payload
    elif format_type == "format_b":
        # Object mapping depot to task list
        # { "assignments": [{ "depotId": 1, "tasks": ["...", "..."] }] }
        payload = {
            "assignments": []
        }
        for depot in solver_result["depots"]:
            payload["assignments"].append({
                "depotId": depot["ID"],
                "tasks": [t["TaskID"] for t in depot["Tasks"]]
            })
        return payload
    else: # format_c
        # Object mapping depot ID string to task IDs list
        # { "1": ["...", "..."] }
        payload = {}
        for depot in solver_result["depots"]:
            payload[str(depot["ID"])] = [t["TaskID"] for t in depot["Tasks"]]
        return payload

class WorkflowHTTPHandler(http.server.BaseHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        log_to_evaluation_service("info", f"GET request received for path: {self.path}")
        # Serve static assets
        if self.path == "/" or self.path == "/index.html":
            self.serve_file("templates/index.html", "text/html")
        elif self.path == "/static/index.css":
            self.serve_file("static/index.css", "text/css")
        elif self.path == "/static/index.js":
            self.serve_file("static/index.js", "application/javascript")
        elif self.path == "/api/config":
            config = load_config()
            self.send_json(config)
        else:
            log_to_evaluation_service("warn", f"GET request 404 for path: {self.path}")
            self.send_error(404, "Page Not Found")

    def do_POST(self):
        log_to_evaluation_service("info", f"POST request received for path: {self.path}")
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length)
        
        try:
            body = json.loads(post_data.decode('utf-8')) if post_data else {}
        except Exception as e:
            log_to_evaluation_service("error", f"Invalid JSON body in POST request: {e}")
            self.send_error(400, f"Invalid JSON body: {e}")
            return

        if self.path == "/api/config":
            config = load_config()
            for key in ["email", "name", "rollNo", "mobileNo", "githubUsername", "accessCode", "submissionEndpoint", "submissionFormat"]:
                if key in body:
                    config[key] = body[key]
            save_config(config)
            log_to_evaluation_service("info", "Configuration saved locally to config.json")
            self.send_json({"success": True, "config": config})
            
        elif self.path == "/api/register":
            config = load_config()
            # Try to register on external API
            url = f"{EVALUATION_SERVICE_BASE}/register"
            payload = {
                "email": config["email"],
                "name": config["name"],
                "rollNo": config["rollNo"],
                "mobileNo": config["mobileNo"],
                "githubUsername": config["githubUsername"],
                "accessCode": config["accessCode"]
            }
            log_to_evaluation_service("info", f"Forwarding registration request for {config['name']} to evaluation-service")
            success, response_body = self.proxy_request(url, "POST", payload)
            if success:
                # Update config with clientID and clientSecret
                config["clientID"] = response_body.get("clientID", "")
                config["clientSecret"] = response_body.get("clientSecret", "")
                save_config(config)
                log_to_evaluation_service("info", "Client registered successfully. Client ID and Secret saved.")
                self.send_json({"success": True, "message": "Registered successfully", "data": response_body})
            else:
                log_to_evaluation_service("error", f"Registration failed with response: {response_body}")
                self.send_json({"success": False, "error": response_body}, status=400)
                
        elif self.path == "/api/auth":
            config = load_config()
            url = f"{EVALUATION_SERVICE_BASE}/auth"
            payload = {
                "email": config["email"],
                "name": config["name"],
                "rollNo": config["rollNo"],
                "accessCode": config["accessCode"],
                "clientID": config["clientID"],
                "clientSecret": config["clientSecret"]
            }
            log_to_evaluation_service("info", "Requesting access token from evaluation-service auth endpoint")
            success, response_body = self.proxy_request(url, "POST", payload)
            if success:
                # Update config with token
                config["token"] = response_body.get("token", "")
                save_config(config)
                log_to_evaluation_service("info", "Client authenticated successfully. Bearer token saved.")
                self.send_json({"success": True, "message": "Authenticated successfully", "data": response_body})
            else:
                log_to_evaluation_service("error", f"Authentication failed with response: {response_body}")
                self.send_json({"success": False, "error": response_body}, status=400)
                
        elif self.path == "/api/fetch-data":
            config = load_config()
            token = config.get("token")
            if not token:
                log_to_evaluation_service("warn", "Fetch data aborted: missing token")
                self.send_json({"success": False, "error": "Not authenticated. Get token first."}, status=401)
                return
                
            headers = {"Authorization": f"Bearer {token}"}
            log_to_evaluation_service("info", "Fetching depots and vehicles datasets from evaluation-service")
            
            # Fetch Depots
            depots_url = f"{EVALUATION_SERVICE_BASE}/depots"
            d_success, depots_res = self.proxy_request(depots_url, "GET", headers=headers)
            
            # Fetch Vehicles (Tasks)
            vehicles_url = f"{EVALUATION_SERVICE_BASE}/vehicles"
            v_success, vehicles_res = self.proxy_request(vehicles_url, "GET", headers=headers)
            
            if d_success and v_success:
                log_to_evaluation_service("info", f"Successfully fetched {len(depots_res.get('depots', []))} depots and {len(vehicles_res.get('vehicles', []))} tasks")
                self.send_json({
                    "success": True, 
                    "depots": depots_res.get("depots", []), 
                    "vehicles": vehicles_res.get("vehicles", [])
                })
            else:
                log_to_evaluation_service("error", "Failed to fetch depots or vehicles from evaluation-service")
                self.send_json({
                    "success": False, 
                    "error": {
                        "depots": depots_res if not d_success else "Success",
                        "vehicles": vehicles_res if not v_success else "Success"
                    }
                }, status=400)
                
        elif self.path == "/api/solve":
            depots = body.get("depots")
            vehicles = body.get("vehicles")
            if not depots or not vehicles:
                log_to_evaluation_service("warn", "Solve request aborted: missing depots or vehicles dataset")
                self.send_json({"success": False, "error": "Missing depots or vehicles data"}, status=400)
                return
                
            log_to_evaluation_service("info", "Starting Multiple Knapsack optimization solver")
            solver_result = solve_multiple_knapsack(depots, vehicles)
            config = load_config()
            formatted_payload = format_solution(solver_result, config["submissionFormat"])
            log_to_evaluation_service("info", f"Solver finished. Total impact: {solver_result['totalImpact']}. Format: {config['submissionFormat']}")
            
            self.send_json({
                "success": True,
                "solverResult": solver_result,
                "formattedPayload": formatted_payload
            })
            
        elif self.path == "/api/submit":
            config = load_config()
            token = config.get("token")
            if not token:
                log_to_evaluation_service("warn", "Submit request aborted: missing token")
                self.send_json({"success": False, "error": "Not authenticated. Get token first."}, status=401)
                return
                
            payload = body.get("payload")
            endpoint = config.get("submissionEndpoint", "/vehicles")
            
            # Submission endpoint on external server
            url = f"{EVALUATION_SERVICE_BASE}{endpoint}"
            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json"
            }
            
            log_to_evaluation_service("info", f"Forwarding solution submission to endpoint {endpoint}")
            success, response_body = self.proxy_request(url, "POST", payload, headers=headers)
            if success:
                log_to_evaluation_service("info", "Solution submitted successfully. Received success response.")
                self.send_json({"success": True, "message": "Solution submitted successfully", "data": response_body})
            else:
                log_to_evaluation_service("error", f"Solution submission failed: {response_body}")
                self.send_json({"success": False, "error": response_body}, status=400)
                
        else:
            log_to_evaluation_service("warn", f"POST request 404 for path: {self.path}")
            self.send_error(404, "API Endpoint Not Found")

    def serve_file(self, file_path, content_type):
        if not os.path.exists(file_path):
            self.send_error(404, f"File {file_path} not found")
            return
            
        try:
            with open(file_path, "rb") as f:
                content = f.read()
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", len(content))
            self.end_headers()
            self.wfile.write(content)
        except Exception as e:
            self.send_error(500, f"Error reading file: {e}")

    def send_json(self, data, status=200):
        try:
            content = json.dumps(data).encode('utf-8')
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", len(content))
            self.end_headers()
            self.wfile.write(content)
        except Exception as e:
            log_to_evaluation_service("error", f"Error sending JSON response: {e}")

    def proxy_request(self, url, method, body=None, headers=None):
        """Helper to send HTTP requests to the external evaluation server."""
        if headers is None:
            headers = {}
            
        # Add basic headers if not specified
        if "User-Agent" not in headers:
            headers["User-Agent"] = "Mozilla/5.0"
            
        data_bytes = None
        if body is not None:
            data_bytes = json.dumps(body).encode('utf-8')
            if "Content-Type" not in headers:
                headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, method=method, data=data_bytes, headers=headers)
        
        try:
            with urllib.request.urlopen(req, timeout=8) as response:
                res_body = response.read().decode('utf-8')
                try:
                    return True, json.loads(res_body) if res_body else {}
                except:
                    return True, {"raw": res_body}
        except urllib.error.HTTPError as e:
            res_body = e.read().decode('utf-8')
            try:
                error_json = json.loads(res_body)
            except:
                error_json = {"message": res_body or str(e)}
            return False, error_json
        except Exception as e:
            return False, {"message": str(e)}

def run_server():
    # Make sure subdirectories exist
    os.makedirs("templates", exist_ok=True)
    os.makedirs("static", exist_ok=True)
    
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), WorkflowHTTPHandler) as httpd:
        print(f"===========================================================")
        print(f"AffordMed Optimization Workflow Dashboard Running...")
        print(f"Local Access URL: http://localhost:{PORT}/")
        print(f"Make sure to open this in your browser to run the workflow!")
        print(f"===========================================================")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server...")

if __name__ == "__main__":
    run_server()
