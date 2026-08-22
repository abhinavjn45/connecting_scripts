const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const cron = require('node-cron');
require('dotenv').config();

// === SECURITY BOOT GUARD ===
// Crash immediately if JWT_SECRET is not set or is still the insecure placeholder.
// This prevents the server from ever starting in an insecure state.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('\n[FATAL] JWT_SECRET is not set or is too short in your .env file.');
  console.error('[FATAL] Generate a secure secret: node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
  console.error('[FATAL] Server startup aborted.\n');
  process.exit(1);
}

const initializeDatabase = require('./config/initDb');

const app = express();
const PORT = process.env.PORT || 5000;

// Trust Proxy for Render/Heroku load balancers (fixes express-rate-limit X-Forwarded-For warning)
app.set('trust proxy', 1);

const allowedOrigins = [
  ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : ['http://localhost:3000']),
  ...(process.env.PUBLIC_FRONTEND_URL ? process.env.PUBLIC_FRONTEND_URL.split(',') : [])
].map(url => url.trim());

// Security Middlewares
app.use(helmet());
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true
}));

// CSRF Protection Middleware for non-GET requests
// Defence: If an Origin/Referer header is present, it must match an allowed origin.
// Browser same-origin policy + HttpOnly + SameSite cookies handle the rest.
// (Note: A future improvement is to route all dashboard API calls through the
//  centralized apiClient utility at src/utils/apiClient.js which sends
//  X-Requested-With: XMLHttpRequest — enabling a stricter layer-2 check here.)
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    const origin = req.headers.origin || req.headers.referer;

    if (!origin) {
      console.warn(`[SECURITY] Blocked CSRF attempt: Missing Origin or Referer header.`);
      return res.status(403).json({ success: false, message: 'CSRF validation failed: Missing Origin.' });
    }

    try {
      // Safely extract just the base origin (e.g. 'https://example.com' from 'https://example.com/path')
      const requestOrigin = new URL(origin).origin;
      const isAllowed = allowedOrigins.includes(requestOrigin);
      
      if (!isAllowed) {
        console.warn(`[SECURITY] Blocked CSRF attempt from origin: ${requestOrigin}`);
        return res.status(403).json({ success: false, message: 'CSRF validation failed: Invalid Origin.' });
      }
    } catch (err) {
      console.warn(`[SECURITY] Blocked CSRF attempt due to malformed header: ${origin}`);
      return res.status(403).json({ success: false, message: 'CSRF validation failed: Malformed Origin.' });
    }
  }
  next();
});


// Body and Cookie Parsing Middleware
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: true, limit: '50kb' }));
app.use(cookieParser());

// Initialize database schema tables on server boot
const backupService = require('./services/backupService');
const cronService = require('./services/cronService');

initializeDatabase().then(() => {
  console.log('Database verification phase completed.');
  // Initialize scheduled backups from the database
  backupService.initScheduledBackups();
  // Initialize invoice cron jobs
  cronService.initCronJobs();
});

// Route Handlers
const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const assetRoutes = require('./routes/assets');
const usersRoutes = require('./routes/users');
const vaultRoutes = require('./routes/vault');
const backupsRoutes = require('./routes/backups');
const healthRoutes = require('./routes/health');
const settingsRoutes = require('./routes/settings');
const blogTaxonomiesRoutes = require('./routes/blogTaxonomies');
const blogsRoutes = require('./routes/blogs');
const leadsRoutes = require('./routes/leads');
const clientsRoutes = require('./routes/clients');
const invoicesRoutes = require('./routes/invoices');
const publicRoutes = require('./routes/public');

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/vault', vaultRoutes);
app.use('/api/backups', backupsRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/blog-taxonomies', blogTaxonomiesRoutes);
app.use('/api/blogs', blogsRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/invoices', invoicesRoutes);
app.use('/api/public', publicRoutes);

// Health Check Endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK' });
});

// Root Route
app.get('/', (req, res) => {
  res.send('Connecting Scripts Backend API is running successfully with MySQL connection.');
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'An internal server error occurred.'
  });
});

// Global Crash Tracker
const db = require('./config/db');
process.on('uncaughtException', async (err) => {
  console.error('[CRITICAL] Uncaught Exception:', err);
  try {
    await db.query(
      `INSERT INTO system_audit_logs (user_id, module_key, action, details, ip_address) VALUES (1, 'system', 'SYSTEM_CRASH', ?, 'localhost')`,
      [err.message || 'Unknown Uncaught Exception']
    );
  } catch (dbErr) {
    console.error('Failed to log crash to DB:', dbErr);
  } finally {
    // LOW-03 Fix: Always exit after an uncaught exception. The process may be in a
    // corrupt/inconsistent state. Exiting allows PM2/systemd to restart it cleanly.
    process.exit(1);
  }
});

process.on('unhandledRejection', async (reason, promise) => {
  console.error('[CRITICAL] Unhandled Rejection at:', promise, 'reason:', reason);
  try {
    const errorMsg = reason instanceof Error ? reason.message : String(reason);
    await db.query(
      `INSERT INTO system_audit_logs (user_id, module_key, action, details, ip_address) VALUES (1, 'system', 'SYSTEM_CRASH', ?, 'localhost')`,
      [`Unhandled Rejection: ${errorMsg}`]
    );
  } catch (dbErr) {
    console.error('Failed to log crash to DB:', dbErr);
  }
  // LOW-03 Fix: Exit on unhandled rejection too — same reasoning as above.
  process.exit(1);
});

app.listen(PORT, () => {
  console.log(`Server is running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

module.exports = app;
