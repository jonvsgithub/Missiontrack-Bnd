import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { errorHandler, notFound } from './middlewares/error.middleware';

// Import Routes
import authRoutes from './routes/auth.routes';
import orgRoutes from './routes/organization.routes';
import deptRoutes from './routes/department.routes';
import userRoutes from './routes/user.routes';
import missionRoutes from './routes/mission.routes';
import approvalRoutes from './routes/approval.routes';
import budgetRoutes from './routes/budget.routes';
import expenseRoutes from './routes/expense.routes';
import notificationRoutes from './routes/notification.routes';
import documentRoutes from './routes/document.routes';
import reportRoutes from './routes/report.routes';

const app = express();

// Middlewares
app.use(helmet());
app.use(helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }));
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files (uploads)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));


// Routes
import routes from './routes/index';
app.use('/api/v1', routes);

// Error Handling
app.use(notFound);
app.use(errorHandler);

export default app;
