import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set.');
}

export const pool = new Pool({
  connectionString: databaseUrl,
  max: 10,
  idleTimeoutMillis: 30000, //close the connection
  connectionTimeoutMillis: 5000, // throw an error if response took more time 
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL error:', error);
});

export async function initializeDatabase(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      category_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      category_name TEXT NOT NULL UNIQUE,
      daily_rate NUMERIC(10,2) NOT NULL CHECK (daily_rate > 0)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS vehicles (
      vehicle_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      category_id INT NOT NULL,
      license_plate TEXT NOT NULL UNIQUE,
      make_model TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available'
        CHECK (status IN ('Available', 'Rented', 'Maintenance')),
      FOREIGN KEY (category_id)
        REFERENCES categories(category_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS customers (
      customer_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      license_no TEXT NOT NULL UNIQUE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS rentals (
      rental_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      customer_id INT NOT NULL,
      vehicle_id INT NOT NULL,
      pickup_date DATE NOT NULL,
      return_date DATE,
      total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0),
      status TEXT NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Completed', 'Overdue', 'Cancelled')),
      CHECK (return_date IS NULL OR return_date >= pickup_date),
      FOREIGN KEY (customer_id)
        REFERENCES customers(customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (vehicle_id)
        REFERENCES vehicles(vehicle_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS payments (
      payment_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      rental_id INT NOT NULL,
      amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
      method TEXT NOT NULL CHECK (method IN ('Cash', 'Card', 'Transfer')),
      FOREIGN KEY (rental_id)
        REFERENCES rentals(rental_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS maintenance (
      maintenance_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      vehicle_id INT NOT NULL,
      service_date DATE NOT NULL,
      cost NUMERIC(10,2) NOT NULL CHECK (cost >= 0),
      FOREIGN KEY (vehicle_id)
        REFERENCES vehicles(vehicle_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `);

  console.log('Database tables initialized successfully.');
}