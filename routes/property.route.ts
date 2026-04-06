import express from 'express'
import { getToken } from '../utils/getToken';
import { searchListings } from '../controllers/listing.controller';

const router = express.Router();

router.get('/listings', searchListings);

router.post('/getToken', async (req, res) => {
    try{
        const token = await getToken();
        res.status(200).json({token});
    }catch(e){
        console.log(e);
        res.status(500).json({error: "Failed to get token"});
    }
})


    

export default router;