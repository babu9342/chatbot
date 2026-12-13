const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const CustomAssistant = require('../models/CustomAssistant');
const UploadedFile = require('../models/UploadedFile');
const { connectTestDB, clearTestDB, disconnectTestDB } = require('./testSetup');

describe('1. Authentication, 2. Authorization (IDOR), and Security Audits', () => {
  let tokenA;
  let userAId;
  let tokenB;
  let userBId;

  beforeAll(async () => {
    await connectTestDB();
    await clearTestDB();
  });

  afterAll(async () => {
    await clearTestDB();
    await disconnectTestDB();
  });

  describe('Authentication Lifecycle & Edge Cases', () => {
    test('Registers User A and User B with bcrypt hashed passwords and valid JWTs', async () => {
      const resA = await request(app).post('/api/auth/register').send({
        name: 'User Alpha',
        email: 'usera@nexaai.test',
        password: 'PasswordA123!',
      });
      expect(resA.status).toBe(201);
      expect(resA.body.token).toBeTruthy();
      expect(resA.body.user.email).toBe('usera@nexaai.test');
      expect(resA.body.user.password).toBeUndefined();
      tokenA = resA.body.token;
      userAId = resA.body.user.id;

      const dbUser = await User.findById(userAId).select('+password');
      expect(dbUser.password).not.toBe('PasswordA123!');
      expect(dbUser.password.startsWith('$2')).toBe(true);

      const resB = await request(app).post('/api/auth/register').send({
        name: 'User Beta',
        email: 'userb@nexaai.test',
        password: 'PasswordB123!',
      });
      expect(resB.status).toBe(201);
      tokenB = resB.body.token;
      userBId = resB.body.user.id;
    });

    test('Rejects duplicate email, invalid email, weak password, empty credentials, and NoSQL injection payloads', async () => {
      const dup = await request(app).post('/api/auth/register').send({
        name: 'Dup User',
        email: 'usera@nexaai.test',
        password: 'PasswordA123!',
      });
      expect(dup.status).toBe(409);

      const badEmail = await request(app).post('/api/auth/register').send({
        name: 'Bad Email',
        email: 'not-an-email',
        password: 'Password123!',
      });
      expect(badEmail.status).toBe(400);

      const weakPass = await request(app).post('/api/auth/register').send({
        name: 'Weak Pass',
        email: 'weak@nexaai.test',
        password: '123',
      });
      expect(weakPass.status).toBe(400);

      const emptyLogin = await request(app).post('/api/auth/login').send({
        email: '',
        password: '',
      });
      expect(emptyLogin.status).toBe(400);

      // NoSQL injection attempt in login body
      const nosqlLogin = await request(app).post('/api/auth/login').send({
        email: { $gt: '' },
        password: { $ne: null },
      });
      expect(nosqlLogin.status).toBe(400);
    });

    test('Login succeeds with valid password and rejects incorrect password', async () => {
      const ok = await request(app).post('/api/auth/login').send({
        email: 'usera@nexaai.test',
        password: 'PasswordA123!',
      });
      expect(ok.status).toBe(200);
      expect(ok.body.token).toBeTruthy();

      const wrong = await request(app).post('/api/auth/login').send({
        email: 'usera@nexaai.test',
        password: 'WrongPassword!',
      });
      expect(wrong.status).toBe(401);
    });

    test('Rejects missing, malformed, invalid-signature, and expired JWT tokens on protected routes', async () => {
      const protectedEndpoints = [
        ['get', '/api/auth/profile'],
        ['get', '/api/chat/conversations'],
        ['get', '/api/ai/models'],
        ['get', '/api/files'],
        ['get', '/api/assistants'],
      ];

      for (const [method, url] of protectedEndpoints) {
        const res = await request(app)[method](url);
        expect(res.status).toBe(401);
      }

      const malformed = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer malformed.token');
      expect(malformed.status).toBe(401);

      const wrongSig = jwt.sign({ id: userAId }, 'wrong_secret_key');
      const invalidSig = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${wrongSig}`);
      expect(invalidSig.status).toBe(401);

      const expiredToken = jwt.sign({ id: userAId }, process.env.JWT_SECRET, { expiresIn: '-5s' });
      const expiredRes = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.message).toMatch(/expired/i);
    });

    test('Profile retrieval, logout, mass assignment protection, and password change work securely', async () => {
      const profile = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(profile.status).toBe(200);
      expect(profile.body.user.email).toBe('usera@nexaai.test');

      // Attempt mass assignment on tokenUsage
      const massAssign = await request(app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          name: 'User Alpha Updated',
          tokenUsage: { totalTokens: 999999 },
          password: 'hackedpassword',
        });
      expect(massAssign.status).toBe(200);
      expect(massAssign.body.user.name).toBe('User Alpha Updated');
      expect(massAssign.body.user.tokenUsage.totalTokens).toBe(0);

      // Change password & verify login
      const badChange = await request(app)
        .put('/api/auth/password')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ currentPassword: 'WrongCurrent', newPassword: 'NewPassword123!' });
      expect(badChange.status).toBe(401);

      const okChange = await request(app)
        .put('/api/auth/password')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ currentPassword: 'PasswordA123!', newPassword: 'NewPassword123!' });
      expect(okChange.status).toBe(200);

      const oldLogin = await request(app).post('/api/auth/login').send({
        email: 'usera@nexaai.test',
        password: 'PasswordA123!',
      });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app).post('/api/auth/login').send({
        email: 'usera@nexaai.test',
        password: 'NewPassword123!',
      });
      expect(newLogin.status).toBe(200);
      tokenA = newLogin.body.token;

      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(logoutRes.status).toBe(200);
    });
  });

  describe('Authorization & IDOR Prevention (User A vs User B)', () => {
    let convAId;
    let assistantAId;
    let fileAId;

    beforeAll(async () => {
      const conv = await Conversation.create({
        userId: userAId,
        title: 'User A Confidential Chat',
        messages: [{ role: 'user', content: 'Secret message A' }],
      });
      convAId = conv._id.toString();

      const assistant = await CustomAssistant.create({
        userId: userAId,
        name: 'User A Private Assistant',
        systemPrompt: 'Private instructions',
      });
      assistantAId = assistant._id.toString();

      const fileDoc = await UploadedFile.create({
        userId: userAId,
        originalName: 'secret-a.txt',
        filename: 'secret-a-test.txt',
        mimeType: 'text/plain',
        size: 18,
        path: 'uploads/nonexistent-test.txt',
        extractedText: 'Confidential text belonging to User A',
        isImage: false,
      });
      fileAId = fileDoc._id.toString();
    });

    test('User A can access own resources; User B is blocked from reading, modifying, or deleting User A conversations', async () => {
      const ownGet = await request(app)
        .get(`/api/chat/${convAId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(ownGet.status).toBe(200);

      const idorGet = await request(app)
        .get(`/api/chat/${convAId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(idorGet.status).toBe(404);

      const idorPut = await request(app)
        .put(`/api/chat/${convAId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ title: 'Hacked Title' });
      expect(idorPut.status).toBe(404);

      const idorDelete = await request(app)
        .delete(`/api/chat/${convAId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(idorDelete.status).toBe(404);

      const idorRegen = await request(app)
        .post(`/api/chat/${convAId}/regenerate`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(idorRegen.status).toBe(404);

      const idorExport = await request(app)
        .get(`/api/chat/${convAId}/export?format=txt`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(idorExport.status).toBe(404);

      const idorShare = await request(app)
        .post(`/api/chat/${convAId}/share`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ enable: true });
      expect(idorShare.status).toBe(404);
    });

    test('User B cannot access or delete User A uploaded files or custom assistants', async () => {
      const idorFileAnalyze = await request(app)
        .post('/api/files/analyze')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ fileId: fileAId, prompt: 'Summarize' });
      expect(idorFileAnalyze.status).toBe(404);

      const idorFileDelete = await request(app)
        .delete(`/api/files/${fileAId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(idorFileDelete.status).toBe(404);

      const idorAssistantPut = await request(app)
        .put(`/api/assistants/${assistantAId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'Hijacked' });
      expect(idorAssistantPut.status).toBe(404);

      const idorAssistantDelete = await request(app)
        .delete(`/api/assistants/${assistantAId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(idorAssistantDelete.status).toBe(404);

      // User B cannot attach User A's assistantId when creating a conversation
      const idorLinkAssistant = await request(app)
        .post('/api/chat/conversations')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ title: 'Attempt Link', assistantId: assistantAId });
      expect(idorLinkAssistant.status).toBe(404);
    });

    test('User B cannot view User A conversations in list or attach User A conversation in stream', async () => {
      const listB = await request(app)
        .get('/api/chat/conversations')
        .set('Authorization', `Bearer ${tokenB}`);
      expect(listB.status).toBe(200);
      expect(listB.body.conversations.some((c) => c._id === convAId)).toBe(false);

      const streamIdor = await request(app)
        .post('/api/ai/stream')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ conversationId: convAId, message: 'Hijack stream' });
      expect(streamIdor.text).toContain('Conversation not found');
    });

    test('Security headers (Helmet) and CORS policy are active', async () => {
      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'https://evil-attacker.example');
      expect(res.status).toBe(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['access-control-allow-origin']).not.toBe('https://evil-attacker.example');
    });
  });
});
