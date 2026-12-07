
import 'dotenv/config';
import { initializeDatabase, pool } from '../src/db/database.js';

const categories = [
  { category_name: 'Economy', daily_rate: 35.00 },
  { category_name: 'SUV', daily_rate: 65.00 },
  { category_name: 'Luxury', daily_rate: 110.00 },
];

const vehicles = [
  { category: 'Economy', plate: 'B-412091', model: 'Toyota Yaris', status: 'Available' },
  { category: 'Economy', plate: 'B-509312', model: 'Hyundai Accent', status: 'Rented' },
  { category: 'SUV', plate: 'M-183920', model: 'Kia Sportage', status: 'Available' },
  { category: 'Luxury', plate: 'B-774102', model: 'BMW 320i', status: 'Maintenance' },
];

const customers = [
  { name: 'Nadia Haddad', phone: '+961-70-112233', license: 'DL-LB-88412' },
  { name: 'Rami Khoury', phone: '+961-71-445566', license: 'DL-LB-51904' },
  { name: 'Layla Mansour', phone: '+961-03-778899', license: 'DL-LB-63029' },
];

const rentals = [
  { license: 'DL-LB-88412', plate: 'B-412091', pickup: '2026-11-01', returnDate: '2026-11-05', amount: 140.00, status: 'Completed' },
  { license: 'DL-LB-88412', plate: 'M-183920', pickup: '2026-11-10', returnDate: '2026-11-14', amount: 260.00, status: 'Completed' },
  { license: 'DL-LB-51904', plate: 'B-509312', pickup: '2026-11-15', returnDate: null, amount: 175.00, status: 'Overdue' },
];

const payments = [
  { license: 'DL-LB-88412', plate: 'B-412091', pickup: '2026-11-01', amount: 140.00, method: 'Card' },
  { license: 'DL-LB-88412', plate: 'M-183920', pickup: '2026-11-10', amount: 260.00, method: 'Transfer' },
  { license: 'DL-LB-51904', plate: 'B-509312', pickup: '2026-11-15', amount: 100.00, method: 'Cash' },
];

const maintenance = [
  { plate: 'B-774102', date: '2026-11-22', cost: 320.00 },
];

async function seedDatabase(): Promise<void> {
  const client = await pool.connect();

  try {
    await initializeDatabase();
    await client.query('BEGIN');

    // Insert categories
    for (const category of categories) {
      await client.query(
        `INSERT INTO categories (category_name, daily_rate)
         VALUES ($1, $2)
         ON CONFLICT (category_name) DO NOTHING`,
        [category.category_name, category.daily_rate],
      );
    }

    // Insert vehicles
    for (const vehicle of vehicles) {
      await client.query(
        `INSERT INTO vehicles (category_id, license_plate, make_model, status)
         SELECT category_id, $2, $3, $4
         FROM categories
         WHERE category_name = $1
         ON CONFLICT (license_plate) DO NOTHING`,
        [vehicle.category, vehicle.plate, vehicle.model, vehicle.status],
      );
    }

    // Insert customers
    for (const customer of customers) {
      await client.query(
        `INSERT INTO customers (full_name, phone, license_no)
         VALUES ($1, $2, $3)
         ON CONFLICT (license_no) DO NOTHING`,
        [customer.name, customer.phone, customer.license],
      );
    }

    // Insert rentals
    for (const rental of rentals) {
      await client.query(
        `INSERT INTO rentals
         (customer_id, vehicle_id, pickup_date, return_date, total_amount, status)
         SELECT c.customer_id, v.vehicle_id, $3, $4, $5, $6
         FROM customers c
         JOIN vehicles v ON v.license_plate = $2
         WHERE c.license_no = $1
         AND NOT EXISTS (
           SELECT 1 FROM rentals r
           WHERE r.customer_id = c.customer_id
           AND r.vehicle_id = v.vehicle_id
           AND r.pickup_date = $3
         )`,
        [rental.license, rental.plate, rental.pickup,
         rental.returnDate, rental.amount, rental.status],
      );
    }

    // Insert payments
    for (const payment of payments) {
      await client.query(
        `INSERT INTO payments (rental_id, amount, method)
         SELECT r.rental_id, $4, $5
         FROM rentals r
         JOIN customers c ON c.customer_id = r.customer_id
         JOIN vehicles v ON v.vehicle_id = r.vehicle_id
         WHERE c.license_no = $1
         AND v.license_plate = $2
         AND r.pickup_date = $3
         AND NOT EXISTS (
           SELECT 1 FROM payments p
           WHERE p.rental_id = r.rental_id
           AND p.amount = $4
           AND p.method = $5
         )`,
        [payment.license, payment.plate, payment.pickup,
         payment.amount, payment.method],
      );
    }

    // Insert maintenance records
    for (const record of maintenance) {
      await client.query(
        `INSERT INTO maintenance (vehicle_id, service_date, cost)
         SELECT vehicle_id, $2, $3
         FROM vehicles
         WHERE license_plate = $1
         AND NOT EXISTS (
           SELECT 1 FROM maintenance m
           WHERE m.vehicle_id = vehicles.vehicle_id
           AND m.service_date = $2
           AND m.cost = $3
         )`,
        [record.plate, record.date, record.cost],
      );
    }

    await client.query('COMMIT');
    console.log('Car Rental database seeded successfully!');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDatabase().catch((error: unknown) => {
  console.error('Failed to seed database:', error);
  process.exitCode = 1;
});