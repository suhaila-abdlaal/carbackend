Vehicle Rental REST API

Project Description:
   This project is a backend REST API for a Vehicle Rental system built with Node.js, Express.js, TypeScript, and PostgreSQL. It organizes code into routes, controllers, services, and repositories with Zod request validation, paginated list endpoints, `HttpOnly` cookie authentication, and centralized error handling.

Technologies Used:
   Node.js and TypeScript
   Express.js (`express.json()`, `cookie-parser`)
   PostgreSQL (`pg`) with Docker Compose
   Zod for request validation
   JWT (`jsonwebtoken`), `bcryptjs`, and `HttpOnly` cookies
   Postman for API testing

Setup Instructions:
 1. Open the project folder in your terminal:
    cd "backend project"

 2. Install project dependencies:
    npm install
 
 3. Create your .env file from .env.example and update values as needed

 4. Start the API server:
    npx tsx src/index.ts    
 

Database Setup Instructions:
 1. Start the PostgreSQL container with Docker Compose using the terminal:
    docker compose up -d

 2. Initialize tables and seed sample data:
    npx tsx scripts/seed.ts
 
Authentication Explanation:

    Registration & Login: POST /api/auth/register validates input, checks for duplicate accounts, hashes passwords with bcryptjs, and stores the user. POST /api/auth/login verifies credentials and never returns password hashes in responses.

    JWT in HttpOnly Cookies: On login or registration, the server signs a JWT using JWT_SECRET and JWT_EXPIRES_IN and writes it to an HttpOnly cookie (access_token). Because the cookie is HttpOnly, client-side browser scripts cannot read it.

    Protected Routes & Logout: Authentication middleware validates the cookie token on protected routes and returns 401 if the token is missing, invalid, or expired. POST /api/auth/logout clears the cookie.

API Endpoints List:
    
 Health & Authentication

    GET /api/health — Check whether the API server is running

    POST /api/auth/register — Register a new user account

    POST /api/auth/login — Authenticate a user and set the HttpOnly JWT cookie

    POST /api/auth/logout — Clear the authentication cookie

    GET /api/auth/me — Return the currently authenticated user


 CRUD Endpoints (categories, vehicles, customers, rentals, payments, maintenance)
 For each <entity> resource above:

    POST /api/<entity> — Create a new record

    GET /api/<entity>?page=1&limit=10 — List records with pagination (data, total, page, totalPages)

    GET /api/<entity>/:id — Retrieve a single record by ID

    PUT /api/<entity>/:id — Update an existing record by ID

    DELETE /api/<entity>/:id — Delete a record by ID