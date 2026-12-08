import { Router } from 'express';
import { exportGameData } from '../pipeline/exporter';
import { buildShareableWebZip } from '../pipeline/shareableZip';

const router = Router();

router.post('/', (_req, res) => {
  try {
    const report = exportGameData();
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.get('/shareable.zip', async (_req, res) => {
  try {
    const { buffer, fileName } = await buildShareableWebZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post('/shareable-zip', async (_req, res) => {
  try {
    const { buffer, fileName } = await buildShareableWebZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
