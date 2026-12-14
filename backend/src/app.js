import express from 'express';
import authRoutes from './routes/authRoutes.js';
import activityRoutes from './routes/activityRoutes.js';
import trackingRoutes from './routes/trackingRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import contactRoutes from './routes/contactRoutes.js';
import leadRoutes from './routes/leadRoutes.js';
import userRoutes from './routes/userRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import campaignAccountRoutes from './routes/campaignAccountRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import salesRepresentativeAnalyticsRoutes from './routes/salesRepresentativeAnalyticsRoutes.js';
import errorHandler from './middleware/errorHandler.js';
import securityHeaders from './middleware/securityHeaders.js';

const app = express();

app.use(securityHeaders);

// Parse public tracking payloads with a smaller limit, before the general API parser.
app.use('/api/tracking', trackingRoutes);
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/users', userRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/campaigns/:campaignId/accounts', campaignAccountRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/sales-representatives', salesRepresentativeAnalyticsRoutes);

app.get('/api/health', (request, response) => {
  response.status(200).json({
    status: 'ok',
    message: 'MarketPulse backend is running',
  });
});

app.use(errorHandler);

export default app;
