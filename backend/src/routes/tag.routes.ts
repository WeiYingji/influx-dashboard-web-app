// FIXME: only confirm the requirement
import express from 'express';
import { setCustomTag, getCustomHierarchy } from '../services/customTag.service';

const router = express.Router();


/**
 * @openapi
 * /tags/set:
 *   post:
 *     summary: Set a custom tag for a path
 *     tags: [Tags]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               path:
 *                 type: string
 *                 example: "projectA/region1/site2"
 *               tag:
 *                 type: string
 *                 example: "important"
 *     responses:
 *       200:
 *         description: Tag set successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Tag set"
 */
router.post('/set', (req, res) => {
  const { path, tag } = req.body;
  setCustomTag(path, tag);
  res.json({ message: 'Tag set' });
});

/**
 * @openapi
 * /tags/hierarchy:
 *   get:
 *     summary: Get custom hierarchy with tags
 *     tags: [Tags]
 *     responses:
 *       200:
 *         description: Hierarchy returned
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               additionalProperties: true
 */
router.get('/hierarchy', (req, res) => {
  const hierarchy = getCustomHierarchy();
  res.json(hierarchy);
});

export default router;
