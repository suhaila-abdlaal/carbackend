import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler } from 'express';
import authRoutes from './auth/authRoutes.js';
import categoryRoutes from './categories/categoryRoutes.js';
import customerRoutes from './customers/customerRoutes.js';
import { HttpError } from './errors/httpError.js';
import maintenanceRoutes from './maintenance/maintenanceRoutes.js';
import paymentRoutes from './payments/paymentRoutes.js';
import rentalRoutes from './rentals/rentalRoutes.js';
import vehicleRoutes from './vehicles/vehicleRoutes.js';

const app = express();

app.use(express.json());
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/rentals', rentalRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/maintenance', maintenanceRoutes);

app.use((_req, _res, next) => {
  next(new HttpError(404, 'Route not found.'));
});

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
};

app.use(errorHandler);

export default app;