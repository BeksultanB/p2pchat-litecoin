import { Router } from 'express';
import { addressesRouter } from './addresses';
import { healthRouter } from './health';
import { nodeRouter } from './node';
import { transactionsRouter } from './transactions';
import { transfersRouter } from './transfers';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/node', nodeRouter);
apiRouter.use('/addresses', addressesRouter);
apiRouter.use('/transactions', transactionsRouter);
apiRouter.use('/transfers', transfersRouter);


