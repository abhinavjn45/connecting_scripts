const express = require('express');
const router = require('express').Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const { validate } = require('../middleware/validator');
const db = require('../config/db');
const verifyToken = require('../middleware/auth');
const { send2FAEmail } = require('../services/emailService');

const ENCRYPTION_KEY = process.env.VAULT_ENCRYPTION_KEY;
const ALGORITHM = 'aes-256-gcm';

// Throw early if key is missing
if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length !== 64) {
  console.error('[FATAL] VAULT_ENCRYPTION_KEY must be a 64-character hex string in .env');
}

const vaultOtpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP requests. Please wait 5 minutes before trying again.' }
});

const vaultRevealLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many password reveal attempts. Please wait 5 minutes.' }
});

const vaultMutationLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many password modifications. Please wait 1 minute.' }
});

// ---------------------------------------------------------
// Helper: Encryption & Decryption (Envelope Encryption)
// ---------------------------------------------------------
function encrypt(text) {
  if (!text) return { encryptedData: null, iv: null, authTag: null };

  // 1. Generate unique Data Encryption Key (DEK)
  const dek = crypto.randomBytes(32);
  
  // 2. Encrypt the actual password using DEK
  const ivText = crypto.randomBytes(12);
  const cipherText = crypto.createCipheriv(ALGORITHM, dek, ivText);
  let encryptedText = cipherText.update(text, 'utf8', 'hex');
  encryptedText += cipherText.final('hex');
  const authTagText = cipherText.getAuthTag().toString('hex');

  // 3. Encrypt the DEK using the static Master Key
  const ivDek = crypto.randomBytes(12);
  const masterKey = Buffer.from(ENCRYPTION_KEY, 'hex');
  const cipherDek = crypto.createCipheriv(ALGORITHM, masterKey, ivDek);
  let encryptedDek = cipherDek.update(dek.toString('hex'), 'utf8', 'hex');
  encryptedDek += cipherDek.final('hex');
  const authTagDek = cipherDek.getAuthTag().toString('hex');

  // 4. Combine into a single payload
  const combined = `env1.${encryptedDek}.${ivDek.toString('hex')}.${authTagDek}.${encryptedText}.${ivText.toString('hex')}.${authTagText}`;

  return {
    encryptedData: combined,
    iv: 'env1', // placeholder to satisfy DB constraints
    authTag: 'env1' // placeholder
  };
}

function decrypt(encryptedData, ivHex, authTagHex) {
  if (!encryptedData) return null;
  try {
    if (encryptedData.startsWith('env1.')) {
      const parts = encryptedData.split('.');
      if (parts.length !== 7) throw new Error('Invalid envelope format');
      const [, encryptedDekHex, dekIvHex, dekAuthTagHex, encryptedTextHex, textIvHex, textAuthTagHex] = parts;

      const masterKey = Buffer.from(ENCRYPTION_KEY, 'hex');
      
      // Decrypt DEK
      const decipherDek = crypto.createDecipheriv(ALGORITHM, masterKey, Buffer.from(dekIvHex, 'hex'));
      decipherDek.setAuthTag(Buffer.from(dekAuthTagHex, 'hex'));
      let dekHex = decipherDek.update(encryptedDekHex, 'hex', 'utf8');
      dekHex += decipherDek.final('utf8');
      const dek = Buffer.from(dekHex, 'hex');

      // Decrypt Text
      const decipherText = crypto.createDecipheriv(ALGORITHM, dek, Buffer.from(textIvHex, 'hex'));
      decipherText.setAuthTag(Buffer.from(textAuthTagHex, 'hex'));
      let text = decipherText.update(encryptedTextHex, 'hex', 'utf8');
      text += decipherText.final('utf8');
      return text;
    }
    
    // Legacy fallback
    if (!ivHex || !authTagHex) return null;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const key = Buffer.from(ENCRYPTION_KEY, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Decryption failed:', error.message);
    return null;
  }
}

// ---------------------------------------------------------
// Helper: Permission Check
// ---------------------------------------------------------
async function checkModulePermission(userId, action) {
  const [rows] = await db.query(
    `SELECT can_${action} as has_permission FROM user_module_permissions WHERE user_id = ? AND module_key = 'passwords'`,
    [userId]
  );
  return rows.length > 0 && rows[0].has_permission === 1;
}

// ---------------------------------------------------------
// Route: GET /api/vault/users/search (Search Active Users)
// Note: Must be placed before /:id so 'users' isn't treated as an ID
// ---------------------------------------------------------
router.get('/users/search', verifyToken, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const { q } = req.query;

  if (!q || q.length < 2) {
    return res.json({ success: true, users: [] });
  }

  try {
    const hasRead = await checkModulePermission(userId, 'read');
    if (!hasRead && userRole !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'You do not have permission to access Password Manager.' });
    }

    const searchTerm = `%${q}%`;
    const [users] = await db.query(`
      SELECT id, first_name, last_name, company_email, username
      FROM users
      WHERE status = 'Active' AND (
        first_name LIKE ? OR 
        last_name LIKE ? OR 
        company_email LIKE ? OR 
        username LIKE ?
      )
      LIMIT 10
    `, [searchTerm, searchTerm, searchTerm, searchTerm]);

    return res.json({ success: true, users });
  } catch (error) {
    console.error('Error searching users:', error);
    return res.status(500).json({ success: false, message: 'Failed to search users.' });
  }
});

// ---------------------------------------------------------
// Route: GET /api/vault (List items)
// ---------------------------------------------------------
router.get('/', verifyToken, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const { page = 1, limit = 25, search = '', sortBy = 'created_at', sortOrder = 'DESC' } = req.query;

  try {
    const hasRead = await checkModulePermission(userId, 'read');
    if (!hasRead && userRole !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'You do not have permission to view the Password Manager.' });
    }

    const offset = (Number(page) - 1) * Number(limit);
    const parsedLimit = Number(limit) > 0 ? Number(limit) : 25;
    
    // Whitelist sortable columns to prevent SQL injection
    const validSortColumns = ['title', 'url', 'username', 'auth_type', 'created_at'];
    let sortColumn = 'v.created_at';
    if (validSortColumns.includes(sortBy)) {
      sortColumn = `v.${sortBy}`;
    }
    const orderDirection = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const searchStr = `%${search}%`;

    let items = [];
    let totalCount = 0;

    if (userRole === 'Super Admin') {
      // Super Admin sees everything (excluding soft-deleted)
      const countQuery = `
        SELECT COUNT(*) as count 
        FROM vault_items v
        WHERE (v.is_deleted IS NULL OR v.is_deleted = 0)
          AND (v.title LIKE ? OR v.url LIKE ? OR v.username LIKE ?)
      `;
      const [countRows] = await db.query(countQuery, [searchStr, searchStr, searchStr]);
      totalCount = countRows[0].count;

      const dataQuery = `
        SELECT v.id, v.title, v.url, v.username, v.auth_type, v.oauth_provider, v.notes, v.created_at, v.added_by, u.first_name, u.last_name
        FROM vault_items v
        LEFT JOIN users u ON v.added_by = u.id
        WHERE (v.is_deleted IS NULL OR v.is_deleted = 0)
          AND (v.title LIKE ? OR v.url LIKE ? OR v.username LIKE ?)
        ORDER BY ${sortColumn} ${orderDirection}
        LIMIT ? OFFSET ?
      `;
      const [rows] = await db.query(dataQuery, [searchStr, searchStr, searchStr, parsedLimit, offset]);
      items = rows;
    } else {
      // Regular user sees what they created OR what was shared with them
      const countQuery = `
        SELECT COUNT(DISTINCT v.id) as count 
        FROM vault_items v
        LEFT JOIN vault_item_access a ON v.id = a.item_id
        WHERE (v.is_deleted IS NULL OR v.is_deleted = 0)
          AND (v.added_by = ? OR a.user_id = ?) 
          AND (v.title LIKE ? OR v.url LIKE ? OR v.username LIKE ?)
      `;
      const [countRows] = await db.query(countQuery, [userId, userId, searchStr, searchStr, searchStr]);
      totalCount = countRows[0].count;

      const dataQuery = `
        SELECT DISTINCT v.id, v.title, v.url, v.username, v.auth_type, v.oauth_provider, v.notes, v.created_at, v.added_by, u.first_name, u.last_name
        FROM vault_items v
        LEFT JOIN users u ON v.added_by = u.id
        LEFT JOIN vault_item_access a ON v.id = a.item_id
        WHERE (v.is_deleted IS NULL OR v.is_deleted = 0)
          AND (v.added_by = ? OR a.user_id = ?) 
          AND (v.title LIKE ? OR v.url LIKE ? OR v.username LIKE ?)
        ORDER BY ${sortColumn} ${orderDirection}
        LIMIT ? OFFSET ?
      `;
      const [rows] = await db.query(dataQuery, [userId, userId, searchStr, searchStr, searchStr, parsedLimit, offset]);
      items = rows;
    }

    return res.json({ 
      success: true, 
      items,
      totalCount,
      page: Number(page),
      limit: parsedLimit
    });
  } catch (error) {
    console.error('Error fetching vault items:', error);
    return res.status(500).json({ success: false, message: 'Failed to load vault items.' });
  }
});

// ---------------------------------------------------------
// Route: POST /api/vault (Create item)
// ---------------------------------------------------------
router.post('/', verifyToken, [
  body('title').trim().notEmpty().withMessage('Title is required.').escape(),
  body('url').optional({ checkFalsy: true }).trim().isURL({ require_protocol: true }).withMessage('Must be a valid URL with http/https.'),
  body('username').optional({ checkFalsy: true }).trim().escape(),
  body('authType').isIn(['password', 'oauth']).withMessage('Invalid authentication type.'),
  body('oauthProvider').optional({ checkFalsy: true }).trim().escape(),
  body('notes').optional({ checkFalsy: true }).trim().escape(),
  body('assignedUsers').optional().isArray().withMessage('Assigned users must be an array.')
], validate, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const { title, url, username, authType, oauthProvider, password, notes, assignedUsers } = req.body;

  try {
    const hasCreate = await checkModulePermission(userId, 'create');
    if (!hasCreate && userRole !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'You do not have permission to create passwords.' });
    }

    let encrypted = { encryptedData: null, iv: null, authTag: null };
    if (authType === 'password' && password) {
      encrypted = encrypt(password);
    }

    // Insert Item
    const [result] = await db.query(
      `INSERT INTO vault_items (title, url, username, auth_type, oauth_provider, encrypted_password, iv, auth_tag, notes, added_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title, url || null, username || null, authType || 'password', oauthProvider || null, 
        encrypted.encryptedData, encrypted.iv, encrypted.authTag, notes || null, userId
      ]
    );

    const newItemId = result.insertId;

    // Insert Access Rights
    if (Array.isArray(assignedUsers) && assignedUsers.length > 0) {
      const parsedUsers = assignedUsers.map(uid => Number(uid)).filter(uid => !isNaN(uid) && uid > 0);
      if (parsedUsers.length > 0) {
        const accessValues = parsedUsers.map(uid => [newItemId, uid]);
        await db.query(`INSERT INTO vault_item_access (item_id, user_id) VALUES ?`, [accessValues]);
      }
    }

    // Audit Log
    await db.query(`INSERT INTO vault_audit_logs (user_id, item_id, action) VALUES (?, ?, 'created')`, [userId, newItemId]);

    return res.json({ success: true, message: 'Vault item created successfully.' });
  } catch (error) {
    console.error('Error creating vault item:', error);
    return res.status(500).json({ success: false, message: 'Failed to create vault item.' });
  }
});

// ---------------------------------------------------------
// Route: POST /api/vault/request-otp
// ---------------------------------------------------------
router.post('/request-otp', verifyToken, vaultOtpLimiter, async (req, res) => {
  const userId = req.user.userId;
  
  try {
    const [users] = await db.query('SELECT first_name, personal_email FROM users WHERE id = ?', [userId]);
    if (users.length === 0) return res.status(404).json({ success: false, message: 'User not found.' });
    
    const user = users[0];
    if (!user.personal_email) {
      return res.status(400).json({ success: false, message: 'No personal email configured on your account. Please update your profile.' });
    }
    const targetEmail = user.personal_email;
    
    // Generate 6-digit OTP
    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const otpExpires = new Date(Date.now() + 5 * 60 * 1000); // 5 min expiry
    
    const hashedOtp = await bcrypt.hash(otpCode, 8);
    await db.query('UPDATE users SET otp_code = ?, otp_expires_at = ? WHERE id = ?', [hashedOtp, otpExpires, userId]);
    
    send2FAEmail(targetEmail, user.first_name, otpCode, 'vault').catch(err => {
      console.error('Failed to send Vault OTP email in background:', err);
    });
    
    return res.json({ success: true, message: 'OTP sent to your email.' });
  } catch (error) {
    console.error('Error requesting Vault OTP:', error);
    return res.status(500).json({ success: false, message: 'Failed to request OTP.' });
  }
});

// ---------------------------------------------------------
// Route: POST /api/vault/:id/reveal (Decrypt Password with Auth)
// ---------------------------------------------------------
router.post('/:id/reveal', verifyToken, vaultRevealLimiter, [
  body('action').trim().isIn(['viewed_password', 'copied_password']).withMessage('Invalid action.'),
  body('authMethod').trim().isIn(['otp']).withMessage('Invalid auth method.'),
  body('authValue').trim().isLength({ min: 6, max: 6 }).isNumeric().withMessage('Verification code must be 6 digits.')
], validate, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const itemId = req.params.id;
  const { action, authMethod, authValue } = req.body; 

  if (!authMethod || !authValue) {
    return res.status(400).json({ success: false, message: 'Authorization required to view password.' });
  }

  try {
    // 1. Verify Authentication
    const [users] = await db.query('SELECT password, otp_code, otp_expires_at, failed_login_attempts, last_failed_login_at FROM users WHERE id = ?', [userId]);
    if (users.length === 0) return res.status(404).json({ success: false, message: 'User not found.' });
    const userRecord = users[0];

    // Check if locked out
    if (userRecord.failed_login_attempts >= 5 && userRecord.last_failed_login_at) {
      const lockTime = 15 * 60 * 1000; // 15 mins
      const timeSinceLastFailure = Date.now() - new Date(userRecord.last_failed_login_at).getTime();
      if (timeSinceLastFailure < lockTime) {
        return res.status(429).json({ success: false, message: 'Too many failed authorization attempts. Locked for 15 minutes.' });
      }
    }

    let isAuthValid = false;
    let authErrorMsg = '';

    if (authMethod === 'password') {
      isAuthValid = await bcrypt.compare(authValue, userRecord.password);
      if (!isAuthValid) authErrorMsg = 'Incorrect Dashboard Password.';
    } else if (authMethod === 'otp') {
      if (!userRecord.otp_code || !userRecord.otp_expires_at) {
        authErrorMsg = 'No active OTP found. Please request a new one.';
      } else if (new Date() > new Date(userRecord.otp_expires_at)) {
        await db.query('UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE id = ?', [userId]);
        authErrorMsg = 'OTP has expired.';
      } else {
        isAuthValid = await bcrypt.compare(authValue, userRecord.otp_code);
        if (!isAuthValid) authErrorMsg = 'Invalid OTP.';
      }
    } else {
      authErrorMsg = 'Invalid auth method.';
    }

    if (!isAuthValid) {
      await db.query(`UPDATE users SET failed_login_attempts = failed_login_attempts + 1, last_failed_login_at = NOW() WHERE id = ?`, [userId]);
      return res.status(401).json({ success: false, message: authErrorMsg });
    }

    // Success! Reset failed attempts
    if (userRecord.failed_login_attempts > 0) {
      await db.query(`UPDATE users SET failed_login_attempts = 0, last_failed_login_at = NULL WHERE id = ?`, [userId]);
    }

    if (authMethod === 'otp') {
      // Clear OTP
      await db.query('UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE id = ?', [userId]);
    }

    // 2. Verify Vault Access
    let hasAccess = false;
    if (userRole === 'Super Admin') {
      hasAccess = true;
    } else {
      const [accessCheck] = await db.query(
        `SELECT 1 FROM vault_items v 
         LEFT JOIN vault_item_access a ON v.id = a.item_id 
         WHERE v.id = ? AND (v.added_by = ? OR a.user_id = ?)`,
        [itemId, userId, userId]
      );
      if (accessCheck.length > 0) hasAccess = true;
    }

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: 'You do not have access to this credential.' });
    }

    // 3. Fetch encrypted data
    const [rows] = await db.query(
      `SELECT auth_type, encrypted_password, iv, auth_tag FROM vault_items WHERE id = ?`,
      [itemId]
    );

    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Item not found.' });
    
    const item = rows[0];
    if (item.auth_type !== 'password') {
      return res.status(400).json({ success: false, message: 'This item does not contain a password (OAuth).' });
    }

    // 4. Decrypt
    const plainTextPassword = decrypt(item.encrypted_password, item.iv, item.auth_tag);
    
    if (plainTextPassword === null) {
      return res.status(500).json({ success: false, message: 'Failed to decrypt password. Data may be corrupted.' });
    }

    // 5. Log Action
    const logAction = (action === 'copied_password') ? 'copied_password' : 'viewed_password';
    await db.query(`INSERT INTO vault_audit_logs (user_id, item_id, action) VALUES (?, ?, ?)`, [userId, itemId, logAction]);

    return res.json({ success: true, password: plainTextPassword });
  } catch (error) {
    console.error('Error revealing password:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ---------------------------------------------------------
// Route: GET /api/vault/:id/access (Get assigned users)
// ---------------------------------------------------------
router.get('/:id/access', verifyToken, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const itemId = req.params.id;

  try {
    // 1. Verify access/ownership
    if (userRole !== 'Super Admin') {
      const [ownership] = await db.query(`SELECT 1 FROM vault_items WHERE id = ? AND added_by = ?`, [itemId, userId]);
      if (ownership.length === 0) {
        const [accessCheck] = await db.query(`SELECT 1 FROM vault_item_access WHERE item_id = ? AND user_id = ?`, [itemId, userId]);
        if (accessCheck.length === 0) {
           return res.status(403).json({ success: false, message: 'You do not have permission to view the access list for this item.' });
        }
      }
    }

    const [rows] = await db.query(`
      SELECT u.id, u.first_name, u.last_name, u.company_email, u.username 
      FROM vault_item_access a
      JOIN users u ON a.user_id = u.id
      WHERE a.item_id = ?
    `, [itemId]);
    return res.json({ success: true, assignedUsers: rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch assigned users.' });
  }
});

// ---------------------------------------------------------
// Route: PUT /api/vault/:id (Update item)
// ---------------------------------------------------------
router.put('/:id', verifyToken, [
  body('title').trim().notEmpty().withMessage('Title is required.').escape(),
  body('url').optional({ checkFalsy: true }).trim().isURL({ require_protocol: true }).withMessage('Must be a valid URL with http/https.'),
  body('username').optional({ checkFalsy: true }).trim().escape(),
  body('authType').isIn(['password', 'oauth']).withMessage('Invalid authentication type.'),
  body('oauthProvider').optional({ checkFalsy: true }).trim().escape(),
  body('notes').optional({ checkFalsy: true }).trim().escape(),
  body('assignedUsers').optional().isArray().withMessage('Assigned users must be an array.')
], validate, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const itemId = req.params.id;
  const { title, url, username, authType, oauthProvider, password, notes, assignedUsers } = req.body;

  try {
    const hasUpdate = await checkModulePermission(userId, 'update');
    if (!hasUpdate && userRole !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'You do not have permission to update passwords.' });
    }

    // Verify ownership/access if not Super Admin
    if (userRole !== 'Super Admin') {
      const [ownership] = await db.query(`SELECT 1 FROM vault_items WHERE id = ? AND added_by = ?`, [itemId, userId]);
      if (ownership.length === 0) {
        return res.status(403).json({ success: false, message: 'Only the original creator can edit this credential.' });
      }
    }

    // If a new password is provided, re-encrypt it. Otherwise keep existing.
    if (authType === 'password' && password) {
      const encrypted = encrypt(password);
      await db.query(
        `UPDATE vault_items 
         SET title = ?, url = ?, username = ?, auth_type = ?, oauth_provider = ?, encrypted_password = ?, iv = ?, auth_tag = ?, notes = ?
         WHERE id = ?`,
        [title, url || null, username || null, authType, oauthProvider || null, encrypted.encryptedData, encrypted.iv, encrypted.authTag, notes || null, itemId]
      );
    } else {
      // Keep old password, just update details
      await db.query(
        `UPDATE vault_items 
         SET title = ?, url = ?, username = ?, auth_type = ?, oauth_provider = ?, notes = ?
         WHERE id = ?`,
        [title, url || null, username || null, authType || 'password', oauthProvider || null, notes || null, itemId]
      );
    }

    // Update Access Rights
    // 1. Delete old rights
    await db.query(`DELETE FROM vault_item_access WHERE item_id = ?`, [itemId]);
    
    // 2. Insert new rights
    if (Array.isArray(assignedUsers) && assignedUsers.length > 0) {
      const parsedUsers = assignedUsers.map(uid => Number(uid)).filter(uid => !isNaN(uid) && uid > 0);
      if (parsedUsers.length > 0) {
        const accessValues = parsedUsers.map(uid => [itemId, uid]);
        await db.query(`INSERT INTO vault_item_access (item_id, user_id) VALUES ?`, [accessValues]);
      }
    }

    await db.query(`INSERT INTO vault_audit_logs (user_id, item_id, action) VALUES (?, ?, 'edited')`, [userId, itemId]);

    return res.json({ success: true, message: 'Vault item updated successfully.' });
  } catch (error) {
    console.error('Error updating vault item:', error);
    return res.status(500).json({ success: false, message: 'Failed to update vault item.' });
  }
});

// ---------------------------------------------------------
// Route: DELETE /api/vault/:id — Soft delete
// ---------------------------------------------------------
router.delete('/:id', verifyToken, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const itemId = req.params.id;

  try {
    const hasDelete = await checkModulePermission(userId, 'delete');
    if (!hasDelete && userRole !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'You do not have permission to delete passwords.' });
    }

    // Verify ownership/access if not Super Admin
    if (userRole !== 'Super Admin') {
      const [ownership] = await db.query(
        `SELECT 1 FROM vault_items WHERE id = ? AND added_by = ? AND (is_deleted IS NULL OR is_deleted = 0)`,
        [itemId, userId]
      );
      if (ownership.length === 0) {
        return res.status(403).json({ success: false, message: 'You can only delete items you created.' });
      }
    }

    // Soft-delete
    const [result] = await db.query(
      `UPDATE vault_items SET is_deleted = 1 WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)`,
      [itemId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Vault item not found.' });
    }
    
    return res.json({ success: true, message: 'Vault item deleted successfully.' });
  } catch (error) {
    console.error(`[vault:DELETE] ${error.message}`);
    return res.status(500).json({ success: false, message: 'Failed to delete vault item.' });
  }
});

// ---------------------------------------------------------
// Route: POST /api/vault/restore/:id — Restore soft-deleted vault item
// ---------------------------------------------------------
router.post('/restore/:id', verifyToken, async (req, res) => {
  const userId = req.user.userId;
  const userRole = req.user.role;
  const itemId = req.params.id;

  try {
    const hasUpdate = await checkModulePermission(userId, 'update');
    if (!hasUpdate && userRole !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'You do not have permission to restore vault items.' });
    }

    const [result] = await db.query(
      `UPDATE vault_items SET is_deleted = 0 WHERE id = ? AND is_deleted = 1`,
      [itemId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Vault item not found or not deleted.' });
    }
    return res.json({ success: true, message: 'Vault item restored successfully.' });
  } catch (error) {
    console.error(`[vault:RESTORE] ${error.message}`);
    return res.status(500).json({ success: false, message: 'Failed to restore vault item.' });
  }
});

module.exports = router;
