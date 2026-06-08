import { Router, Request, Response } from 'express';
import { getJiraConfigFromEnv, importJiraTicket } from '../services/jiraService';
import { normalizeTicketKey } from '../services/jiraAdfParser';

export function createJiraRouter(): Router {
  const router = Router();

  router.get('/jira/:ticketKey', async (req: Request, res: Response) => {
    const config = getJiraConfigFromEnv();
    if (!config) {
      res.status(503).json({
        error:
          'Jira is not configured on the server. Set JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN.',
      });
      return;
    }

    try {
      const ticketKey = normalizeTicketKey(req.params.ticketKey);
      const ticket = await importJiraTicket(config, ticketKey);
      res.json({ ticket });
    } catch (err) {
      const message = (err as Error).message;
      const status = message.includes('Invalid') || message.includes('not found') ? 400 : 500;
      res.status(status).json({ error: message });
    }
  });

  return router;
}
