import express from 'express'
import { getLastSync, runInitialIngest } from '../services/initIngestion.service';
import { SyncService } from '../services/sync.service';
import { validateGcpOidc } from '../middleware/auth.middleware';

const router = express.Router();


// Incremental Sync (New/Modified data) - Run every 10 mins via Cloud Scheduler
router.post('/incrementalSync', validateGcpOidc, async (req, res) => {
    try {
        await SyncService.runIncrementalSync();
        res.status(200).json({ message: "Incremental sync completed successfully" });
    } catch (error) {
        res.status(500).json({ message: "Incremental sync failed", error });
    }
})

// Cleanup Job (Delete missing data) - Run once daily via Cloud Scheduler
router.post('/runCleanup', validateGcpOidc, async (req, res) => {
    try {
        await SyncService.runCleanup();
        res.status(200).json({ message: "Cleanup completed successfully" });
    } catch (error) {
        res.status(500).json({ message: "Cleanup failed", error });
    }
})


router.get('/lastSync', async(req, res) => {
    try {
        const lastSync = await getLastSync();
        if(!lastSync){
            return res.status(200).json({ lastSync: null });
        }
        res.status(200).json({ lastSync: lastSync.toISOString() });
    } catch (error) {
        res.status(500).json({ message: "Failed to get last sync", error });
    }
})

export default router;