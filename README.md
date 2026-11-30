# FixMyCity – Civic Complaint Management System

FixMyCity is a full-stack web application designed to simplify civic issue reporting and complaint management. It provides a centralized platform where citizens can report public issues, administrators can manage and assign complaints, and field workers can update work progress.

The system aims to improve transparency, accountability and communication throughout the civic complaint resolution process.

## Features

### Citizen
- Register and log in securely.
- Sign in using Google.
- Submit civic complaints with descriptions, categories, locations and photographs.
- Track complaint status and history.
- View submitted complaints.
- Edit or delete complaints that are still pending.
- Provide feedback on resolved complaints.
- Report a lack of progress on complaints marked as In Progress.

### Admin
- Access an administrator dashboard.
- View and manage submitted complaints.
- Verify or reject complaints.
- Assign complaints to departments and field workers.
- Set complaint priorities.
- Monitor complaint progress.
- Review submitted completion evidence.
- Approve completed work or request rework.
- Manage field worker accounts.

### Field Worker
- Access assigned complaints.
- View complaint details and location.
- Start assigned work.
- Submit progress updates and remarks.
- Upload completion photographs.
- Submit completed work for administrator verification.

## Complaint Workflow

1. Citizen submits a complaint.
2. Administrator verifies or rejects the complaint.
3. Administrator assigns the complaint to a department and field worker.
4. Field worker starts the work and updates progress.
5. Field worker uploads completion evidence.
6. Administrator reviews the submitted work.
7. Administrator approves the work or requests rework.
8. Once approved, the complaint is marked as Resolved.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Backend | Python, Flask |
| Database | MongoDB |
| Database Connectivity | PyMongo |
| Authentication | JWT |
| Google Authentication | Google Identity Services |
| Image Uploads | Flask file handling |
| API Communication | REST APIs |
| Styling | CSS |

## Project Structure

```text
fix-my-city/
│
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── auth.py
│   │   ├── complaints.py
│   │   ├── admin.py
│   │   ├── worker.py
│   │   └── ...
│   │
│   ├── run.py
│   ├── init_db.py
│   ├── requirements.txt
│   └── .env.example
│
├── fixmycity/
│   ├── public/
│   ├── src/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── ...
│   ├── package.json
│   └── index.html
│
└── README.md
```

## Getting Started

### Prerequisites

Install the following before running the application:

- Python 3.10 or later
- Node.js and npm
- MongoDB Community Server
- Git

### 1. Clone the repository

```bash
git clone https://github.com/HimaniVP646/fix-my-city.git
cd fix-my-city
```

### 2. Backend Setup

Open a terminal and navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it on Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install the required packages:

```bash
python -m pip install -r requirements.txt
```

Create a `.env` file in the backend directory using `.env.example` as a reference.

Configure the following environment variables:

```env
MONGO_URI=mongodb://localhost:27017/
DATABASE_NAME=fixmycity
JWT_SECRET_KEY=your_secret_key
GOOGLE_CLIENT_ID=your_google_client_id
```

Initialize the database:

```bash
python init_db.py
```

Start the Flask backend:

```bash
python run.py
```

Backend URL:

`http://127.0.0.1:5000`

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd fixmycity
```

Install dependencies:

```bash
npm install
```

Create a `.env` file in the frontend directory:

```env
VITE_GOOGLE_CLIENT_ID=your_google_client_id
```

Start the Vite development server:

```bash
npm run dev
```

Frontend URL:

`http://localhost:5173`

### 4. Database Configuration

Make sure MongoDB is running before starting the application.

The application uses the `fixmycity` database and initializes the required collections and indexes through the database initialization script.

### 5. Google Authentication

To enable Google sign-in, configure a Google OAuth 2.0 Web Client ID in the Google Cloud Console.

Use the same client ID in both backend and frontend environment files. Configure the appropriate authorized JavaScript origins for local development.

## Complaint Categories

The application supports civic issues such as:

- Road Damage and Potholes
- Garbage
- Water Leakage
- Streetlight Issues
- Drainage
- Public Infrastructure
- Public Nuisance and Misuse
- Other Civic Issues

## Security and Data Handling

- JWT-based authentication.
- Role-based access control for citizens, administrators and workers.
- Password hashing.
- Input validation on backend APIs.
- Protected routes for role-specific dashboards.
- Uploaded images are stored on the backend, while their references are maintained in MongoDB.

**Important:** Environment files containing credentials and secrets should never be committed to the repository.

## Future Enhancements

- SLA-based complaint tracking.
- Recurring civic issue identification.
- Geographical complaint visualization.
- Enhanced complaint analytics.
- Improved citizen escalation and resolution verification.

## Project Information

**Project Name:** FixMyCity

**Category:** Full-Stack Web Development

**Repository:** [HimaniVP646/fix-my-city](https://github.com/HimaniVP646/fix-my-city)

**Purpose:** Academic project demonstrating a role-based civic complaint management system.
