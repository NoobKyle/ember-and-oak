import {
  assetCreateSchema,
  assetListQuerySchema,
  assetUpdateSchema,
  idParamSchema,
  inventoryCountSchema,
  inventoryItemListQuerySchema,
  inventoryItemSchema,
  inventoryItemUpdateSchema,
  inventoryTxnListQuerySchema,
  inventoryTxnSchema,
  maintenanceCompleteSchema,
  maintenanceCreateSchema,
  maintenanceListQuerySchema,
  maintenanceUpdateSchema,
  reorderSchema,
  reviewDiscrepancySchema,
  valuationQuerySchema,
} from '@ember/shared';
import { Router } from 'express';
import * as c from '../controllers/inventory.controller';
import { validate } from '../middleware/validate';

const byId = { params: idParamSchema };

/** /api/inventory: stock items, movements, counts, alerts, reordering and valuation. */
export const inventoryRouter = Router();

inventoryRouter.get('/overview', c.overview);
inventoryRouter.get('/items', validate({ query: inventoryItemListQuerySchema }), c.listItems);
inventoryRouter.post('/items', validate({ body: inventoryItemSchema }), c.createItem);
inventoryRouter.get('/items/:id', validate(byId), c.getItem);
inventoryRouter.patch('/items/:id', validate({ ...byId, body: inventoryItemUpdateSchema }), c.updateItem);
inventoryRouter.get('/locations', c.listLocations);
inventoryRouter.get('/transactions', validate({ query: inventoryTxnListQuerySchema }), c.listTransactions);
inventoryRouter.post('/transactions', validate({ body: inventoryTxnSchema }), c.createTransaction);
inventoryRouter.get('/transactions/:id', validate(byId), c.getTransaction);
inventoryRouter.post('/counts', validate({ body: inventoryCountSchema }), c.submitCount);
inventoryRouter.post('/discrepancies/:id/review', validate({ ...byId, body: reviewDiscrepancySchema }), c.reviewDiscrepancy);
inventoryRouter.get('/alerts', c.listAlerts);
inventoryRouter.post('/reorder', validate({ body: reorderSchema }), c.reorder);
inventoryRouter.get('/valuation', validate({ query: valuationQuerySchema }), c.getValuation);

/** /api/assets: fixed-asset register, depreciation schedule and maintenance. */
export const assetsRouter = Router();

assetsRouter.get('/', validate({ query: assetListQuerySchema }), c.listAssets);
assetsRouter.post('/', validate({ body: assetCreateSchema }), c.createAsset);
assetsRouter.get('/maintenance', validate({ query: maintenanceListQuerySchema }), c.listMaintenance);
assetsRouter.post('/maintenance', validate({ body: maintenanceCreateSchema }), c.createMaintenance);
assetsRouter.get('/maintenance/:id', validate(byId), c.getMaintenance);
assetsRouter.patch('/maintenance/:id', validate({ ...byId, body: maintenanceUpdateSchema }), c.updateMaintenance);
assetsRouter.post('/maintenance/:id/complete', validate({ ...byId, body: maintenanceCompleteSchema }), c.completeMaintenance);
assetsRouter.post('/maintenance/:id/resolve', validate({ ...byId, body: maintenanceCompleteSchema }), c.completeMaintenance);
assetsRouter.get('/:id', validate(byId), c.getAsset);
assetsRouter.patch('/:id', validate({ ...byId, body: assetUpdateSchema }), c.updateAsset);
