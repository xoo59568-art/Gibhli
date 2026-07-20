import axios from 'axios';
import FormData from 'form-data';
import { v4 as uuidv4 } from 'uuid';

function generateClientId(length = 40) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = '';
  for (let i = 0; i < length; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

export default async function removeBgHandler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ status: false, message: 'Method Not Allowed' });
    }
    const url = req.query.url || req.body.url;
    let dataUri = req.body.image; 

    if (!url && !dataUri) {
        return res.status(400).json({
            status: false,
            message: "Parameter 'url' or 'image' (base64) is required."
        });
    }

    try {
        if (url && !dataUri) {
            const imageResponse = await axios.get(url, { responseType: 'arraybuffer' });
            const buffer = Buffer.from(imageResponse.data);
            const contentType = imageResponse.headers['content-type'] || 'image/jpeg';
            const base64Data = buffer.toString('base64');
            dataUri = `data:${contentType};base64,${base64Data}`;
        }

        const anonymousUserId = uuidv4();
        const requestTimestamp = (Date.now() / 1000).toFixed(3);
        const clientId = generateClientId();
    
        const form = new FormData();
        form.append('image', dataUri);
        form.append('output_type', 'image');
        form.append('output_format', 'url');
        form.append('auto_delete_data', 'true');
        form.append('user_profile_id', 'null');
        form.append('anonymous_user_id', anonymousUserId);
        form.append('request_timestamp', requestTimestamp);
        form.append('user_is_subscribed', 'false');
        form.append('client_id', clientId);
    
        const apiRes = await axios.post("https://ai-api.magicstudio.com/api/remove-background", form, {
            headers: {
                ...form.getHeaders(),
                'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36',
                'Accept': 'application/json, text/plain, */*',
                'origin': 'https://magicstudio.com',
                'referer': 'https://magicstudio.com/background-remover/editor/'
            },
        });

        if (apiRes.data && apiRes.data.status === 'success' && apiRes.data.results) {
            const resultUrl = apiRes.data.results[0].image;

            const finalImageResponse = await axios.get(resultUrl, { responseType: 'arraybuffer' });
            res.setHeader('Content-Type', 'image/png');
            return res.send(Buffer.from(finalImageResponse.data));
        } else {
            throw new Error("API format invalid or background removal failed.");
        }

    } catch (error) {
        console.error(error);
        res.status(500).json({ 
            status: false, 
            message: error.response?.data || error.message 
        });
    }
}
